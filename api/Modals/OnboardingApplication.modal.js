import mongoose from "mongoose";

const onboardingDocSchema = new mongoose.Schema({
  docType: { type: String, required: true }, // e.g., "10th Marksheet"
  url: { type: String, default: "" },
  publicId: { type: String, default: "" },
  fileName: { type: String, default: "" },
  mimeType: { type: String, default: "" },
  size: { type: Number, default: 0 },
  status: { 
    type: String, 
    enum: ["pending", "verified", "rejected"], 
    default: "pending" 
  }
});

const onboardingApplicationSchema = new mongoose.Schema({
  // HR Inputs
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true },
  designation: { type: String, default: "" },
  department: { type: String, default: "" },
  location: { type: String, default: "" },
  
  // Security
  token: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  
  // Status Tracking
  status: { 
    type: String, 
    enum: ["link_sent", "docs_submitted", "verified", "offer_sent", "completed"], 
    default: "link_sent" 
  },
  
  // Employee Inputs (Filled in Step 2)
  phone: { type: String, default: "" },
  dob: { type: Date, default: null },
  currentAddress: { type: String, default: "" },
  permanentAddress: { type: String, default: "" },
  documents: [onboardingDocSchema],
  
  // Final Offer
  offerLetterPath: { type: String, default: "" },
  offerSentAt: { type: Date, default: null },
  
  // Audit
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
}, { timestamps: true });

export default mongoose.model("OnboardingApplication", onboardingApplicationSchema);