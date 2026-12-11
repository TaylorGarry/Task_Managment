import OnboardingApplication from "../Modals/OnboardingApplication.modal.js";
import { ONBOARDING_DOCUMENTS } from "../constants/onboardingDocs.js";
import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// ── GET /onboarding/application/verify?token=XXX ──
// Called when the candidate opens the public link
export const verifyOnboardingToken = async (req, res) => {
  try {
    const token = String(req.query?.token || "").trim();
    if (!token) return res.status(400).json({ message: "Token is required" });

    const application = await OnboardingApplication.findOne({ token });
    if (!application) {
      return res.status(404).json({ message: "Invalid or expired link" });
    }

    if (new Date() > application.expiresAt) {
      return res.status(410).json({ message: "This link has expired. Please contact HR." });
    }

    if (application.status === "completed") {
      return res.status(400).json({ message: "This onboarding is already completed." });
    }

    if (application.status === "offer_sent") {
      return res.status(400).json({ message: "Your offer letter has already been sent. Contact HR for changes." });
    }

    // Return the candidate's basic info + required doc list + already-uploaded docs
    return res.status(200).json({
      name: application.name,
      email: application.email,
      designation: application.designation,
      location: application.location,
      status: application.status,
      phone: application.phone,
      dob: application.dob,
      currentAddress: application.currentAddress,
      permanentAddress: application.permanentAddress,
      requiredDocuments: ONBOARDING_DOCUMENTS,
      uploadedDocuments: application.documents || [],
    });
  } catch (error) {
    console.error("verifyOnboardingToken error:", error);
    return res.status(500).json({ message: "Server error", error: error.message });
  }
};

// ── POST /onboarding/application/upload-asset ──
// Called once per file when the candidate picks a document
// Body: multipart form-data with `token` + `file` + `docKey`
export const uploadOnboardingAsset = async (req, res) => {
  try {
    const token = String(req.body?.token || "").trim();
    const docKey = String(req.body?.docKey || "").trim();
    const file = req.file;

    if (!token) return res.status(400).json({ message: "Token is required" });
    if (!docKey) return res.status(400).json({ message: "Document key is required" });
    if (!file) return res.status(400).json({ message: "No file uploaded" });

    const docDef = ONBOARDING_DOCUMENTS.find((d) => d.key === docKey);
    if (!docDef) return res.status(400).json({ message: "Invalid document type" });

    const application = await OnboardingApplication.findOne({ token });
    if (!application) return res.status(404).json({ message: "Invalid or expired link" });
    if (new Date() > application.expiresAt) {
      return res.status(410).json({ message: "This link has expired." });
    }
    if (["verified", "offer_sent", "completed"].includes(application.status)) {
      return res.status(400).json({ message: "Uploads are no longer allowed for this application." });
    }

    // Upload to Cloudinary
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `task_management/onboarding/${application._id}`,
          resource_type: "auto",
          use_filename: true,
          unique_filename: true,
          overwrite: false,
        },
        (error, uploadResult) => {
          if (error) return reject(error);
          resolve(uploadResult);
        }
      );
      stream.end(file.buffer);
    });

    // Remove any previous doc of the same type (in case the candidate re-uploads)
    application.documents = (application.documents || []).filter(
      (d) => d.docType !== docDef.label
    );

    // Add the new file
    application.documents.push({
      docType: docDef.label,
      url: result.secure_url,
      publicId: result.public_id,
      fileName: file.originalname,
      mimeType: file.mimetype,
      size: result.bytes,
      status: "pending",
    });

    // If status was link_sent, move to docs_submitted (partial uploads allowed)
    if (application.status === "link_sent") {
      application.status = "docs_submitted";
    }

    await application.save();

    return res.status(200).json({
      message: "File uploaded",
      document: {
        docType: docDef.label,
        url: result.secure_url,
        publicId: result.public_id,
        fileName: file.originalname,
        mimeType: file.mimetype,
        size: result.bytes,
        status: "pending",
      },
    });
  } catch (error) {
    console.error("uploadOnboardingAsset error:", error);
    return res.status(500).json({ message: "Upload failed", error: error.message });
  }
};

// ── POST /onboarding/application/submit ──
// Called when the candidate clicks "Submit All Documents"
// Body: { token, phone, dob, currentAddress, permanentAddress }
export const submitOnboardingDocuments = async (req, res) => {
  try {
    const { token, phone, dob, currentAddress, permanentAddress } = req.body;
    if (!token) return res.status(400).json({ message: "Token is required" });

    const application = await OnboardingApplication.findOne({ token });
    if (!application) return res.status(404).json({ message: "Invalid or expired link" });
    if (new Date() > application.expiresAt) {
      return res.status(410).json({ message: "This link has expired." });
    }
    if (["verified", "offer_sent", "completed"].includes(application.status)) {
      return res.status(400).json({ message: "This application has already been submitted." });
    }

    // Confirm all 9 required docs are present
    const uploadedLabels = new Set((application.documents || []).map((d) => d.docType));
    const missing = ONBOARDING_DOCUMENTS.filter((d) => d.required && !uploadedLabels.has(d.label));
    if (missing.length > 0) {
      return res.status(400).json({
        message: "Some required documents are missing",
        missing: missing.map((d) => d.label),
      });
    }

    application.phone = String(phone || "").trim();
    application.dob = dob ? new Date(dob) : null;
    application.currentAddress = String(currentAddress || "").trim();
    application.permanentAddress = String(permanentAddress || "").trim();
    application.status = "docs_submitted";

    await application.save();

    return res.status(200).json({
      message: "Documents submitted successfully. HR will review them shortly.",
      status: application.status,
    });
  } catch (error) {
    console.error("submitOnboardingDocuments error:", error);
    return res.status(500).json({ message: "Submit failed", error: error.message });
  }
};