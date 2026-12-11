import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  CheckCircle2, Upload, FileText, Loader2, AlertCircle,
  User, Phone, Calendar, MapPin, ShieldCheck, ChevronRight
} from "lucide-react";

// 1. Create a CLEAN axios instance so no global configs interfere
const publicAxios = axios.create({
  baseURL: "https://fdbs-server-a9gqg.ondigitalocean.app/api/v1",
  headers: {
    "Content-Type": "application/json",
  },
});

// 2. Extract token reliably from the URL string
const getTokenFromHash = () => {
  const fullUrl = window.location.href;
  const tokenMatch = fullUrl.match(/token=([^&]+)/);
  return tokenMatch ? tokenMatch[1] : null;
};

export default function OnboardingUpload() {
  const [token] = useState(() => getTokenFromHash());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const [application, setApplication] = useState(null);
  const [uploaded, setUploaded] = useState({});
  const [uploading, setUploading] = useState({});
  const [fileErrors, setFileErrors] = useState({});

  const [form, setForm] = useState({
    phone: "",
    dob: "",
    currentAddress: "",
    permanentAddress: "",
  });

  // ── Load application on mount ──
  useEffect(() => {
    if (!token) {
      setError("Missing token in URL");
      setLoading(false);
      return;
    }

    publicAxios
      .get(`/onboarding/application/verify`, { params: { token } })
      .then((res) => {
        setApplication(res.data);
        setForm({
          phone: res.data.phone || "",
          dob: res.data.dob ? res.data.dob.slice(0, 10) : "",
          currentAddress: res.data.currentAddress || "",
          permanentAddress: res.data.permanentAddress || "",
        });

        const preUploaded = {};
        for (const doc of res.data.uploadedDocuments || []) {
          const matched = (res.data.requiredDocuments || []).find(
            (d) => d.label === doc.docType
          );
          if (matched) {
            preUploaded[matched.key] = {
              url: doc.url,
              fileName: doc.fileName,
              publicId: doc.publicId,
            };
          }
        }
        setUploaded(preUploaded);
      })
      .catch((err) => {
        setError(err.response?.data?.message || "Failed to load application");
      })
      .finally(() => setLoading(false));
  }, [token]);

  // ── Upload a single file ──
  const handleFileChange = async (docKey, file) => {
    if (!file) return;

    const allowed = ["application/pdf", "image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setFileErrors((p) => ({ ...p, [docKey]: "Only PDF / JPG / PNG / WEBP allowed" }));
      return;
    }

    // 🔥 SECURITY CHECK: Max size 10 KB
    if (file.size > 10 * 1024) {
      setFileErrors((p) => ({ ...p, [docKey]: "Max file size is 10 KB" }));
      return;
    }

    setFileErrors((p) => ({ ...p, [docKey]: "" }));
    setUploading((p) => ({ ...p, [docKey]: true }));

    try {
      const fd = new FormData();
      fd.append("token", token);
      fd.append("docKey", docKey);
      fd.append("file", file);

      const res = await publicAxios.post(`/onboarding/application/upload-asset`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setUploaded((p) => ({
        ...p,
        [docKey]: {
          url: res.data.document.url,
          fileName: res.data.document.fileName,
          publicId: res.data.document.publicId,
        },
      }));
    } catch (err) {
      setFileErrors((p) => ({
        ...p,
        [docKey]: err.response?.data?.message || "Upload failed. Try again.",
      }));
    } finally {
      setUploading((p) => ({ ...p, [docKey]: false }));
    }
  };

  const handleRemove = (docKey) => {
    setUploaded((p) => {
      const copy = { ...p };
      delete copy[docKey];
      return copy;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const missing = (application.requiredDocuments || []).filter(
      (d) => d.required && !uploaded[d.key]
    );
    if (missing.length > 0) {
      alert(`Please upload all required documents. Missing: ${missing.map((d) => d.label).join(", ")}`);
      return;
    }

    // 🔥 SECURITY CHECK: Phone must be exactly 10 digits
    if (!form.phone || form.phone.length !== 10) {
      alert("Please enter a valid 10-digit phone number.");
      return;
    }

    try {
      await publicAxios.post(`/onboarding/application/submit`, {
        token,
        ...form,
      });
      setSuccess(true);
    } catch (err) {
      alert(err.response?.data?.message || "Submit failed");
    }
  };

  // ── Loading / error screens ──
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="animate-spin text-cyan-600" size={40} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center">
          <AlertCircle className="mx-auto text-rose-500 mb-3" size={48} />
          <h2 className="text-xl font-semibold text-slate-800 mb-2">Cannot Open Form</h2>
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-emerald-50 px-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center border border-emerald-100">
          <CheckCircle2 className="mx-auto text-emerald-500 mb-4" size={64} />
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Documents Submitted!</h2>
          <p className="text-sm text-slate-600 mb-4">
            Thank you, <span className="font-semibold">{application.name}</span>. HR will review your documents and get back to you shortly.
          </p>
          <p className="text-xs text-slate-400">
            You can close this window now.
          </p>
        </div>
      </div>
    );
  }

  const uploadedCount = Object.keys(uploaded).length;
  const totalRequired = application.requiredDocuments?.filter((d) => d.required).length || 0;
  const progress = (uploadedCount / totalRequired) * 100;

  // ── Main Form ──
  return (
    <div className="min-h-screen bg-slate-50/50 py-10 px-4">
      <div className="max-w-3xl mx-auto">

        {/* Header Banner */}
        <div className="bg-gradient-to-r from-cyan-600 to-cyan-800 rounded-2xl p-8 text-white mb-8 shadow-lg relative overflow-hidden">
          <div className="absolute top-0 right-0 opacity-10 transform translate-x-10 -translate-y-10">
            <ShieldCheck size={200} />
          </div>
          <div className="relative z-10">
            <h1 className="text-2xl font-bold">Documents Required</h1>
            <p className="text-cyan-100 text-sm mt-1">
              {application.name} &nbsp;|&nbsp; {application.designation} &nbsp;|&nbsp; {application.location}
            </p>

            <div className="mt-6">
              <div className="flex justify-between text-xs font-medium text-cyan-100 mb-1.5">
                <span>Upload Progress</span>
                <span>{uploadedCount} of {totalRequired} uploaded</span>
              </div>
              <div className="w-full bg-cyan-900/50 rounded-full h-2.5">
                <div
                  className="bg-emerald-400 h-2.5 rounded-full transition-all duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 pb-24">

          {/* Documents Upload Section */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4 bg-slate-50/50">
              <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                <FileText className="text-cyan-600" size={20} />
                Upload Documents
              </h2>
              <p className="text-xs text-slate-500 mt-1">Maximum file size allowed: 10 KB (PDF, JPG, PNG)</p>
            </div>

            <div className="p-6 space-y-4">
              {application.requiredDocuments.map((doc) => {
                const isUploaded = !!uploaded[doc.key];
                const isUploading = !!uploading[doc.key];
                const errMsg = fileErrors[doc.key];

                return (
                  <div
                    key={doc.key}
                    className={`rounded-xl border-2 p-4 transition-all duration-200 ${isUploaded
                      ? "border-emerald-200 bg-emerald-50/30"
                      : "border-slate-200 bg-white hover:border-cyan-300"
                      }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <p className="font-medium text-slate-800 text-sm flex items-center gap-2">
                          {doc.label}
                          {doc.required && <span className="text-rose-500">*</span>}
                        </p>

                        {isUploaded && (
                          <div className="mt-2 flex items-center gap-2 text-sm text-emerald-700 bg-emerald-100/50 px-3 py-1.5 rounded-lg w-fit">
                            <CheckCircle2 size={16} />
                            <span className="truncate max-w-[200px] font-medium">{uploaded[doc.key].fileName}</span>
                            <button
                              type="button"
                              onClick={() => handleRemove(doc.key)}
                              className="text-xs text-rose-500 hover:underline ml-2 font-semibold"
                            >
                              Remove
                            </button>
                          </div>
                        )}

                        {errMsg && <p className="mt-2 text-xs font-medium text-rose-600 flex items-center gap-1"><AlertCircle size={12} /> {errMsg}</p>}
                      </div>

                      <div className="flex-shrink-0">
                        {isUploading ? (
                          <div className="flex items-center gap-2 text-cyan-600 text-sm font-medium bg-cyan-50 px-4 py-2 rounded-lg">
                            <Loader2 size={16} className="animate-spin" />
                            Uploading...
                          </div>
                        ) : isUploaded ? (
                          <div className="flex items-center justify-center w-10 h-10 bg-emerald-100 rounded-full">
                            <FileText size={20} className="text-emerald-600" />
                          </div>
                        ) : (
                          <label className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-cyan-50 text-cyan-700 border border-cyan-200 px-4 py-2 text-sm font-medium hover:bg-cyan-100 transition-colors">
                            <Upload size={16} />
                            Upload
                            <input
                              type="file"
                              className="hidden"
                              accept=".pdf,.jpg,.jpeg,.png,.webp"
                              onChange={(e) => handleFileChange(doc.key, e.target.files?.[0])}
                              disabled={isUploading}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Personal Details Section */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4 bg-slate-50/50">
              <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                <User className="text-cyan-600" size={20} />
                Personal Details
              </h2>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1">
                    <Phone size={14} className="text-slate-400" /> Phone Number *
                  </label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                      setForm({ ...form, phone: val });
                    }}
                    placeholder="10-digit mobile number"
                    maxLength={10}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 transition-all"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1">
                    <Calendar size={14} className="text-slate-400" /> Date of Birth
                  </label>
                  <input
                    type="date"
                    value={form.dob}
                    onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1">
                  <MapPin size={14} className="text-slate-400" /> Current Address
                </label>
                <textarea
                  value={form.currentAddress}
                  onChange={(e) => setForm({ ...form, currentAddress: e.target.value })}
                  rows={2}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 transition-all resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1">
                  <MapPin size={14} className="text-slate-400" /> Permanent Address
                </label>
                <textarea
                  value={form.permanentAddress}
                  onChange={(e) => setForm({ ...form, permanentAddress: e.target.value })}
                  rows={2}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 transition-all resize-none"
                />
              </div>
            </div>
          </div>

          {/* Sticky Submit Footer */}
          <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-4 shadow-[0_-10px_30px_-15px_rgba(0,0,0,0.1)] z-40">
            <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
              <div className="text-sm text-slate-500 hidden sm:block">
                {uploadedCount < totalRequired
                  ? `Please upload ${totalRequired - uploadedCount} more document(s)`
                  : "All required documents uploaded"}
              </div>
              <button
                type="submit"
                disabled={uploadedCount < totalRequired}
                className="w-full sm:w-auto px-8 py-3 bg-cyan-600 text-white font-semibold rounded-xl hover:bg-cyan-700 transition-all disabled:bg-slate-300 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-sm"
              >
                {uploadedCount < totalRequired ? (
                  <>Upload All Documents ({uploadedCount}/{totalRequired})</>
                ) : (
                  <>Submit Documents <ChevronRight size={18} /></>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}