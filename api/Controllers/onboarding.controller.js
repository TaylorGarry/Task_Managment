// import crypto from "crypto";
// import OnboardingApplication from "../Modals/OnboardingApplication.modal.js";
// import { sendOnboardingLinkEmail, sendOfferLetterEmail } from "../utils/onboardingLinkEmail.js";
// import { isHrDepartment, isPrivilegedUser, isSuperAdmin } from "../utils/roleAccess.js";
// import { generateOfferLetterPDF } from "../utils/offerLetter.service.js";

// // ── STEP 1: HR sends the public onboarding link ──
// export const sendOnboardingLink = async (req, res) => {
//   try {
//     if (!isPrivilegedUser(req.user || {})) {
//       return res.status(403).json({ message: "Only HR/Admin can send onboarding links" });
//     }

//     const { name, email, designation, department, location } = req.body;

//     if (!name || !email || !designation) {
//       return res.status(400).json({ message: "Name, email, and designation are required" });
//     }

//     const existingApp = await OnboardingApplication.findOne({
//       email,
//       status: { $in: ["link_sent", "docs_submitted", "verified", "offer_sent"] },
//     });

//     if (existingApp) {
//       return res.status(400).json({
//         message: "An active onboarding link already exists for this email.",
//         applicationId: existingApp._id,
//       });
//     }

//     const token = crypto.randomBytes(32).toString("hex");
//     const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

//     const application = await OnboardingApplication.create({
//       name,
//       email,
//       designation,
//       department: department || "",
//       location: location || "",
//       token,
//       expiresAt,
//       status: "link_sent",
//       createdBy: req.user?._id || null,
//     });

//     const baseUrl = String(process.env.PUBLIC_ONBOARDING_URL_BASE || "https://crm.fdbs.in").replace(/\/$/, "");
//     const uploadLink = `${baseUrl}/#/onboarding/upload?token=${token}`;

//     try {
//       await sendOnboardingLinkEmail({
//         to: email,
//         name,
//         designation,
//         location: location || "Gurugram",
//         uploadLink,
//       });
//     } catch (emailErr) {
//       console.error("Onboarding email send failed:", emailErr?.message || emailErr);
//     }

//     return res.status(201).json({
//       message: "Onboarding link sent successfully",
//       application: {
//         _id: application._id,
//         name: application.name,
//         email: application.email,
//         designation: application.designation,
//         status: application.status,
//         expiresAt: application.expiresAt,
//         uploadLink,
//       },
//     });
//   } catch (error) {
//     console.error("Send onboarding link error:", error);
//     return res.status(500).json({ message: "Server error", error: error.message });
//   }
// };

// // ── GET ALL PENDING APPLICATIONS (FOR HR DASHBOARD) ──
// export const getAllOnboardingApplications = async (req, res) => {
//   try {
//     if (!isHrDepartment(req.user || {}) && !isSuperAdmin(req.user || {})) {
//       return res.status(403).json({ message: "Only HR/Admin can view applications" });
//     }

//     const applications = await OnboardingApplication.find({
//       status: { $ne: "completed" }
//     }).sort({ createdAt: -1 });

//     return res.status(200).json(applications);
//   } catch (error) {
//     console.error("Get all applications error:", error);
//     return res.status(500).json({ message: "Server error", error: error.message });
//   }
// };

// // ── VERIFY OR REJECT A SINGLE DOCUMENT ──
// export const verifySingleDocument = async (req, res) => {
//   try {
//     if (!isHrDepartment(req.user || {}) && !isSuperAdmin(req.user || {})) {
//       return res.status(403).json({ message: "Only HR/Admin can verify documents" });
//     }

//     const { applicationId, docId } = req.params;
//     const { status } = req.body; // "verified" or "rejected"

//     if (!["verified", "rejected"].includes(status)) {
//       return res.status(400).json({ message: "Invalid status" });
//     }

//     const application = await OnboardingApplication.findById(applicationId);
//     if (!application) return res.status(404).json({ message: "Application not found" });

//     const doc = application.documents.id(docId);
//     if (!doc) return res.status(404).json({ message: "Document not found" });

//     doc.status = status;

//     const allVerified = application.documents.every(d => d.status === "verified");
//     if (allVerified && application.documents.length > 0) {
//       application.status = "verified"; 
//     } else {
//       application.status = "docs_submitted"; 
//     }

//     await application.save();

//     return res.status(200).json({
//       message: `Document ${status}`,
//       application,
//       allVerified
//     });
//   } catch (error) {
//     console.error("Verify document error:", error);
//     return res.status(500).json({ message: "Server error", error: error.message });
//   }
// };

// // ── SEND OFFER LETTER MANUALLY ──
// export const sendManualOfferLetter = async (req, res) => {
//   try {
//     if (!isHrDepartment(req.user || {}) && !isSuperAdmin(req.user || {})) {
//       return res.status(403).json({ message: "Only HR/Admin can send offers" });
//     }

//     const { applicationId } = req.params;
//     const { name, designation, ctc, joiningDate } = req.body;

//     const application = await OnboardingApplication.findById(applicationId);
//     if (!application) return res.status(404).json({ message: "Application not found" });

//     const allVerified = application.documents.every(doc => doc.status === "verified");
//     if (!allVerified) {
//       return res.status(400).json({ message: "All documents must be verified before sending the offer." });
//     }

//     let offerLetterPath = "";
//     try {
//       offerLetterPath = await generateOfferLetterPDF({
//         name,
//         designation,
//         ctc,
//         joiningDate,
//       });
//     } catch (pdfErr) {
//       console.error("Offer PDF generation failed:", pdfErr);
//       return res.status(500).json({ message: "Failed to generate PDF" });
//     }

//     try {
//       await sendOfferLetterEmail({
//         to: application.email,
//         name,
//         designation,
//         offerLetterPath
//       });
//     } catch (emailErr) {
//       console.error("Offer email send failed:", emailErr);
//       return res.status(500).json({ message: "Failed to send email" });
//     }

//     application.status = "offer_sent";
//     application.offerLetterPath = offerLetterPath;
//     application.offerSentAt = new Date();
//     application.designation = designation; 
//     await application.save();

//     return res.status(200).json({ message: "Offer letter sent successfully", application });
//   } catch (error) {
//     console.error("Send offer error:", error);
//     return res.status(500).json({ message: "Server error", error: error.message });
//   }
// };

// // ── STEP 5: GET DETAILS FOR PRE-FILLING THE SIGNUP FORM ──
// export const getOnboardingDetailsForPrefill = async (req, res) => {
//   try {
//     const application = await OnboardingApplication.findById(req.params.id);
//     if (!application) {
//       return res.status(404).json({ message: "Onboarding application not found" });
//     }

//     return res.status(200).json(application);
//   } catch (error) {
//     console.error("Get onboarding details error:", error);
//     return res.status(500).json({ message: "Server error", error: error.message });
//   }
// };


import crypto from "crypto";
import OnboardingApplication from "../Modals/OnboardingApplication.modal.js";
import { sendOnboardingLinkEmail, sendOfferLetterEmail } from "../utils/onboardingLinkEmail.js";
import { isHrDepartment, isPrivilegedUser, isSuperAdmin } from "../utils/roleAccess.js";
import { generateOfferLetterPDF } from "../utils/offerLetter.service.js";

// ── STEP 1: HR sends the public onboarding link ──
export const sendOnboardingLink = async (req, res) => {
  try {
    if (!isPrivilegedUser(req.user || {})) {
      return res.status(403).json({ message: "Only HR/Admin can send onboarding links" });
    }

    const { name, email, designation, department, location } = req.body;

    if (!name || !email || !designation) {
      return res.status(400).json({ message: "Name, email, and designation are required" });
    }

    const existingApp = await OnboardingApplication.findOne({
      email,
      status: { $in: ["link_sent", "docs_submitted", "verified", "offer_sent"] },
    });

    if (existingApp) {
      return res.status(400).json({
        message: "An active onboarding link already exists for this email.",
        applicationId: existingApp._id,
      });
    }

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const application = await OnboardingApplication.create({
      name,
      email,
      designation,
      department: department || "",
      location: location || "",
      token,
      expiresAt,
      status: "link_sent",
      createdBy: req.user?._id || null,
    });

    const baseUrl = String(process.env.PUBLIC_ONBOARDING_URL_BASE || "https://crm.fdbs.in").replace(/\/$/, "");
    const uploadLink = `${baseUrl}/#/onboarding/upload?token=${token}`;

    try {
      await sendOnboardingLinkEmail({
        to: email,
        name,
        designation,
        location: location || "Gurugram",
        uploadLink,
      });
    } catch (emailErr) {
      console.error("Onboarding email send failed:", emailErr?.message || emailErr);
    }

    return res.status(201).json({
      message: "Onboarding link sent successfully",
      application: {
        _id: application._id,
        name: application.name,
        email: application.email,
        designation: application.designation,
        status: application.status,
        expiresAt: application.expiresAt,
        uploadLink,
      },
    });
  } catch (error) {
    console.error("Send onboarding link error:", error);
    return res.status(500).json({ message: "Server error", error: error.message });
  }
};

// ── GET ALL APPLICATIONS (FOR HR DASHBOARD) ──
export const getAllOnboardingApplications = async (req, res) => {
  try {
    if (!isHrDepartment(req.user || {}) && !isSuperAdmin(req.user || {})) {
      return res.status(403).json({ message: "Only HR/Admin can view applications" });
    }

    // Changed: Fetch ALL applications (including 'completed') so they remain in the table
    const applications = await OnboardingApplication.find({}).sort({ createdAt: -1 });

    return res.status(200).json(applications);
  } catch (error) {
    console.error("Get all applications error:", error);
    return res.status(500).json({ message: "Server error", error: error.message });
  }
};

// ── VERIFY OR REJECT A SINGLE DOCUMENT ──
export const verifySingleDocument = async (req, res) => {
  try {
    if (!isHrDepartment(req.user || {}) && !isSuperAdmin(req.user || {})) {
      return res.status(403).json({ message: "Only HR/Admin can verify documents" });
    }

    const { applicationId, docId } = req.params;
    const { status } = req.body; // "verified" or "rejected"

    if (!["verified", "rejected"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const application = await OnboardingApplication.findById(applicationId);
    if (!application) return res.status(404).json({ message: "Application not found" });

    const doc = application.documents.id(docId);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    doc.status = status;

    const allVerified = application.documents.every(d => d.status === "verified");
    if (allVerified && application.documents.length > 0) {
      application.status = "verified"; 
    } else {
      application.status = "docs_submitted"; 
    }

    await application.save();

    return res.status(200).json({
      message: `Document ${status}`,
      application,
      allVerified
    });
  } catch (error) {
    console.error("Verify document error:", error);
    return res.status(500).json({ message: "Server error", error: error.message });
  }
};

// ── SEND OFFER LETTER MANUALLY ──
export const sendManualOfferLetter = async (req, res) => {
  try {
    if (!isHrDepartment(req.user || {}) && !isSuperAdmin(req.user || {})) {
      return res.status(403).json({ message: "Only HR/Admin can send offers" });
    }

    const { applicationId } = req.params;
    const { name, designation, ctc, joiningDate } = req.body;

    const application = await OnboardingApplication.findById(applicationId);
    if (!application) return res.status(404).json({ message: "Application not found" });

    const allVerified = application.documents.every(doc => doc.status === "verified");
    if (!allVerified) {
      return res.status(400).json({ message: "All documents must be verified before sending the offer." });
    }

    let offerLetterPath = "";
    try {
      offerLetterPath = await generateOfferLetterPDF({
        name,
        designation,
        ctc,
        joiningDate,
      });
    } catch (pdfErr) {
      console.error("Offer PDF generation failed:", pdfErr);
      return res.status(500).json({ message: "Failed to generate PDF" });
    }

    try {
      await sendOfferLetterEmail({
        to: application.email,
        name,
        designation,
        offerLetterPath
      });
    } catch (emailErr) {
      console.error("Offer email send failed:", emailErr);
      return res.status(500).json({ message: "Failed to send email" });
    }

    application.status = "offer_sent";
    application.offerLetterPath = offerLetterPath;
    application.offerSentAt = new Date();
    application.designation = designation; 
    await application.save();

    return res.status(200).json({ message: "Offer letter sent successfully", application });
  } catch (error) {
    console.error("Send offer error:", error);
    return res.status(500).json({ message: "Server error", error: error.message });
  }
};

// ── STEP 5: GET DETAILS FOR PRE-FILLING THE SIGNUP FORM ──
export const getOnboardingDetailsForPrefill = async (req, res) => {
  try {
    const application = await OnboardingApplication.findById(req.params.id);
    if (!application) {
      return res.status(404).json({ message: "Onboarding application not found" });
    }

    return res.status(200).json(application);
  } catch (error) {
    console.error("Get onboarding details error:", error);
    return res.status(500).json({ message: "Server error", error: error.message });
  }
};

// ── DELETE ONBOARDING APPLICATION ──
export const deleteOnboardingApplication = async (req, res) => {
  try {
    if (!isHrDepartment(req.user || {}) && !isSuperAdmin(req.user || {})) {
      return res.status(403).json({ message: "Only HR/Admin can delete applications" });
    }

    const { id } = req.params;
    const deletedApp = await OnboardingApplication.findByIdAndDelete(id);

    if (!deletedApp) {
      return res.status(404).json({ message: "Application not found" });
    }

    return res.status(200).json({ message: "Onboarding application deleted successfully" });
  } catch (error) {
    console.error("Delete onboarding error:", error);
    return res.status(500).json({ message: "Server error", error: error.message });
  }
};