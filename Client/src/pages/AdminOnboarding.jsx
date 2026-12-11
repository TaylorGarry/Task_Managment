import React, { useEffect, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  CheckCircle2, XCircle, Loader2, Send, ChevronLeft,
  Plus, X, Eye, FileText, CheckCircle, Trash2
} from "lucide-react";
import { toast } from "react-hot-toast";
import { DESIGNATION_OPTIONS } from "../constants/designationOptions.js";
import { DEPARTMENT_OPTIONS } from "../utils/roleAccess.js";

// const API_BASE = "http://localhost:4000/api/v1";
const API_BASE = import.meta.env.VITE_API_URL || "https://fdbs-server-a9gqg.ondigitalocean.app/api/v1";

export default function AdminOnboarding() {
  const { user } = useSelector((state) => state.auth);
  const token = user?.token || user?.accessToken;
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedApp, setSelectedApp] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [isSendingLink, setIsSendingLink] = useState(false);
  const [linkData, setLinkData] = useState({
    name: "",
    email: "",
    designation: "",
    department: "",
    location: "",
  });
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [offerData, setOfferData] = useState({
    name: "",
    designation: "",
    ctc: "",
    joiningDate: "",
  });

  const fetchApplications = async () => {
    if (!token) return;
    try {
      const res = await axios.get(`${API_BASE}/onboarding/applications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setApplications(res.data);
    } catch (err) {
      toast.error("Failed to load applications");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchApplications(); }, [token]);

  const handleSendLink = async (e) => {
    e.preventDefault();
    setIsSendingLink(true);
    try {
      await axios.post(`${API_BASE}/onboarding/send-link`, linkData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success("Onboarding link sent successfully!");
      setShowLinkModal(false);
      setLinkData({ name: "", email: "", designation: "", department: "Operations", location: "Gurugram" });
      fetchApplications();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send link");
    } finally {
      setIsSendingLink(false);
    }
  };
  const handleVerifyDoc = async (appId, docId, status) => {
    try {
      const res = await axios.patch(`${API_BASE}/onboarding/application/${appId}/document/${docId}`, { status }, { headers: { Authorization: `Bearer ${token}` } });
      toast.success(`Document ${status}`);
      const updatedApp = res.data.application;
      setApplications(apps => apps.map(a => a._id === appId ? updatedApp : a));
      if (selectedApp?._id === appId) setSelectedApp(updatedApp);
    } catch (err) {
      toast.error("Failed to update doc");
    }
  };
  const openOfferModal = () => {
    setOfferData({
      name: selectedApp.name || "",
      designation: selectedApp.designation || "",
      ctc: "",
      joiningDate: new Date().toISOString().split("T")[0],
    });
    setShowOfferModal(true);
  };
  const handleSendOffer = async (e) => {
    e.preventDefault();
    try {
      toast.loading("Generating PDF and sending offer...", { id: "offer" });
      await axios.post(
        `${API_BASE}/onboarding/application/${selectedApp._id}/send-offer`,
        offerData,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Offer sent successfully!", { id: "offer" });
      setShowOfferModal(false);
      fetchApplications();
      setSelectedApp(null);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send offer", { id: "offer" });
    }
  };
  const openDeleteModal = (app) => {
    setDeleteTarget(app);
    setShowDeleteModal(true);
  };
  const handleDeleteApplication = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await axios.delete(`${API_BASE}/onboarding/application/${deleteTarget._id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success("Onboarding application deleted");
      setShowDeleteModal(false);
      setDeleteTarget(null);
      fetchApplications();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete application");
    } finally {
      setIsDeleting(false);
    }
  };
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="animate-spin text-blue-600" size={40} />
      </div>
    );
  }
  if (selectedApp) {
    const allVerified = selectedApp.documents.every(d => d.status === "verified");

    return (
      <div className="p-6 max-w-5xl mx-auto mt-2">
        <button onClick={() => setSelectedApp(null)} className="text-sm font-medium text-blue-600 cursor-pointer mb-4 hover:underline flex items-center gap-1">
          <ChevronLeft size={16} /> Back
        </button>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Header */}
          <div className="border-b border-slate-200 px-6 py-5 bg-slate-50 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-800">Reviewing: {selectedApp.name}</h2>
              <p className="text-sm text-slate-500 mt-1">
                {selectedApp.email} &nbsp;|&nbsp; {selectedApp.designation} &nbsp;|&nbsp; {selectedApp.location}
              </p>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${selectedApp.status === "completed" ? "bg-emerald-100 text-emerald-700" :
              selectedApp.status === "offer_sent" ? "bg-blue-100 text-blue-700" :
                selectedApp.status === "verified" ? "bg-indigo-100 text-indigo-700" :
                  "bg-amber-100 text-amber-700"
              }`}>
              {selectedApp.status === "completed" ? "CREATED" : selectedApp.status.replace(/_/g, " ").toUpperCase()}
            </span>
          </div>
          <div className="p-6">
            <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
              <FileText size={18} /> Uploaded Documents ({selectedApp.documents.length})
            </h3>
            <div className="space-y-3">
              {selectedApp.documents.map((doc) => (
                <div key={doc._id} className="flex items-center justify-between border border-slate-200 p-4 rounded-lg bg-white">
                  <div>
                    <p className="font-medium text-slate-800 text-sm">{doc.docType}</p>
                    <a href={doc.url} target="_blank" rel="noreferrer" className="text-xs text-blue-600 hover:underline flex items-center gap-1 mt-1">
                      <Eye size={12} /> View Document
                    </a>
                  </div>
                  <div className="flex gap-2">
                    {doc.status === "pending" && (
                      <>
                        <button onClick={() => handleVerifyDoc(selectedApp._id, doc._id, "verified")} className="bg-emerald-500 text-white px-3 py-1.5 rounded text-xs font-medium hover:bg-emerald-600 transition flex items-center gap-1">
                          <CheckCircle2 size={14} /> Verify
                        </button>
                        <button onClick={() => handleVerifyDoc(selectedApp._id, doc._id, "rejected")} className="bg-rose-500 text-white px-3 py-1.5 rounded text-xs font-medium hover:bg-rose-600 transition flex items-center gap-1">
                          <XCircle size={14} /> Reject
                        </button>
                      </>
                    )}
                    {doc.status === "verified" && <span className="text-emerald-600 text-xs font-bold flex items-center gap-1 bg-emerald-50 px-2 py-1 rounded"><CheckCircle2 size={14} /> Verified</span>}
                    {doc.status === "rejected" && <span className="text-rose-600 text-xs font-bold flex items-center gap-1 bg-rose-50 px-2 py-1 rounded"><XCircle size={14} /> Rejected</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="border-t border-slate-200 p-6 bg-slate-50">
            {selectedApp.status === "completed" ? (
              <div className="bg-emerald-100 border border-emerald-200 p-4 rounded-lg text-center">
                <h4 className="font-bold text-emerald-800 flex items-center justify-center gap-2">
                  <CheckCircle size={20} /> Employee Profile Successfully Created
                </h4>
              </div>
            ) : allVerified ? (
              <div className="bg-emerald-50 border border-emerald-200 p-5 rounded-lg flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-emerald-800">All documents verified!</h4>
                  <p className="text-sm text-emerald-600">You can now generate and send the offer letter.</p>
                </div>
                <button onClick={openOfferModal} className="bg-emerald-600 text-white px-5 py-2.5 rounded-lg font-medium cursor-pointer flex items-center gap-2 hover:bg-emerald-700 transition shadow-sm">
                  <Send size={16} /> Prepare Offer Letter
                </button>
              </div>
            ) : (
              <p className="text-sm text-slate-500 text-center">Verify all documents to unlock the "Send Offer" button.</p>
            )}
          </div>
        </div>

        {/* ── OFFER MODAL ── */}
        {showOfferModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
            <div className="w-full max-w-md bg-white rounded-xl shadow-xl overflow-hidden">
              <div className="flex justify-between items-center border-b px-5 py-4">
                <h3 className="font-bold text-slate-800">Prepare Offer Details</h3>
                <button onClick={() => setShowOfferModal(false)} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
              </div>
              <form onSubmit={handleSendOffer} className="p-5 space-y-4">
                <div>
                  <label className="text-sm font-medium text-slate-700">Candidate Name</label>
                  <input type="text" required value={offerData.name} onChange={e => setOfferData({ ...offerData, name: e.target.value })} className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700">Designation</label>
                  <input type="text" required value={offerData.designation} onChange={e => setOfferData({ ...offerData, designation: e.target.value })} className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700">Annual CTC</label>
                  <input type="number" required placeholder="e.g. 500000" value={offerData.ctc} onChange={e => setOfferData({ ...offerData, ctc: e.target.value })} className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700">Date of Joining</label>
                  <input type="date" required value={offerData.joiningDate} onChange={e => setOfferData({ ...offerData, joiningDate: e.target.value })} className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-blue-500 cursor-pointer" />
                </div>
                <button type="submit" className="w-full bg-blue-600 text-white font-medium py-2.5 rounded-lg cursor-pointer hover:bg-blue-700 transition mt-2 flex justify-center items-center gap-2">
                  <Send size={16} /> Generate & Send Offer
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = applications.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(applications.length / itemsPerPage);

  const paginate = (pageNumber) => setCurrentPage(pageNumber);

  const handleItemsPerPageChange = (e) => {
    setItemsPerPage(Number(e.target.value));
    setCurrentPage(1);
  };

  // ── List View ──
  return (
    <div className="p-6 max-w-7xl mx-auto ">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Onboarding Pipeline</h1>
          <p className="text-sm text-slate-500 mt-1">Manage candidate documents, offer letters, and profile creation.</p>
        </div>
        <button
          onClick={() => setShowLinkModal(true)}
          className="bg-blue-600 text-white px-4 py-2.5 rounded-lg font-medium flex items-center gap-2 hover:bg-blue-700 transition shadow-sm cursor-pointer"
        >
          <Plus size={18} /> Send Link
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-5 py-4 font-semibold">Candidate</th>
              <th className="px-5 py-4 font-semibold">Role</th>
              <th className="px-5 py-4 font-semibold">Date Sent</th>
              <th className="px-5 py-4 font-semibold">Status</th>
              <th className="px-5 py-4 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {currentItems.map(app => (
              <tr key={app._id} className="hover:bg-slate-50 transition">
                <td className="px-5 py-4">
                  <p className="font-medium text-slate-800">{app.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{app.email}</p>
                </td>
                <td className="px-5 py-4 text-slate-700">{app.designation}</td>
                <td className="px-5 py-4 text-slate-500">{new Date(app.createdAt).toLocaleDateString()}</td>
                <td className="px-5 py-4">
                  <span className={`px-2.5 py-1 rounded-md text-xs font-semibold ${app.status === "completed" ? "bg-emerald-100 text-emerald-700" :
                    app.status === "offer_sent" ? "bg-blue-100 text-blue-700" :
                      app.status === "verified" ? "bg-indigo-100 text-indigo-700" :
                        app.status === "docs_submitted" ? "bg-amber-100 text-amber-700" :
                          "bg-slate-100 text-slate-700"
                    }`}>
                    {app.status === "completed" ? "CREATED" : app.status === "link_sent" ? "LINK SENT" : app.status.replace(/_/g, " ").toUpperCase()}
                  </span>
                </td>
                <td className="px-5 py-4 text-right flex justify-end items-center gap-2">
                  <button onClick={() => setSelectedApp(app)} className="text-blue-600 cursor-pointer text-sm font-medium hover:underline">
                    Review
                  </button>
                  {app.status === "offer_sent" && (
                    <Link to={`/signup?onboardId=${app._id}`} className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-xs font-medium hover:bg-blue-700 transition shadow-sm">
                      Create Profile
                    </Link>
                  )}
                  {app.status === "completed" && (
                    <span className="text-emerald-600 font-medium px-3 py-1.5 text-xs bg-emerald-50 rounded-md flex items-center gap-1 border border-emerald-100">
                      <CheckCircle size={14} /> Created
                    </span>
                  )}
                  <button
                    onClick={() => openDeleteModal(app)}
                    className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1.5 rounded-md transition"
                    title="Delete Application"
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
            {applications.length === 0 && (
              <tr>
                <td colSpan="5" className="text-center py-12 text-slate-500">
                  No onboarding applications found. Click "Send Link" to get started.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* ── PAGINATION CONTROLS ── */}
        {applications.length > 0 && (
          <div className="flex flex-wrap items-center justify-between border-t border-slate-200 px-5 py-4 bg-slate-50 gap-4">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span>Show</span>
              <select
                value={itemsPerPage}
                onChange={handleItemsPerPageChange}
                className="border border-slate-300 rounded-md px-2 py-1 bg-white outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span>entries</span>
            </div>

            <span className="text-sm text-slate-500">
              Showing <span className="font-medium">{indexOfFirstItem + 1}</span> to{" "}
              <span className="font-medium">{Math.min(indexOfLastItem, applications.length)}</span> of{" "}
              <span className="font-medium">{applications.length}</span> results
            </span>

            <div className="flex gap-1">
              <button
                onClick={() => paginate(currentPage - 1)}
                disabled={currentPage === 1}
                className="px-3 py-1.5 border border-slate-200 rounded-md text-sm text-slate-600 disabled:opacity-50 hover:bg-white cursor-pointer disabled:cursor-not-allowed"
              >
                Previous
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((number) => (
                <button
                  key={number}
                  onClick={() => paginate(number)}
                  className={`px-3 py-1.5 border rounded-md text-sm cursor-pointer ${currentPage === number
                    ? "bg-blue-600 text-white border-blue-600"
                    : "border-slate-200 text-slate-600 hover:bg-white"
                    }`}
                >
                  {number}
                </button>
              ))}
              <button
                onClick={() => paginate(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 border border-slate-200 rounded-md text-sm text-slate-600 disabled:opacity-50 hover:bg-white cursor-pointer disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
      {showLinkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-5 flex items-center justify-between text-white">
              <div>
                <h3 className="text-lg font-bold">Send Onboarding Link</h3>
                <p className="text-blue-100 text-xs mt-0.5">Invite a candidate to upload their documents.</p>
              </div>
              <button onClick={() => setShowLinkModal(false)} className="text-blue-100 hover:text-white transition cursor-pointer">
                <X size={22} />
              </button>
            </div>

            <form onSubmit={handleSendLink} className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Candidate Name</label>
                  <input type="text" required placeholder="e.g. Mitali Sibal" value={linkData.name} onChange={e => setLinkData({ ...linkData, name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all text-sm" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
                  <input type="email" required placeholder="candidate@gmail.com" value={linkData.email} onChange={e => setLinkData({ ...linkData, email: e.target.value })} className="w-full border border-slate-300 rounded-lg px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Designation</label>
                  <select required value={linkData.designation} onChange={e => setLinkData({ ...linkData, designation: e.target.value })} className="w-full border border-slate-300 rounded-lg px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all text-sm bg-white cursor-pointer">
                    <option value="">Select Designation</option>
                    {DESIGNATION_OPTIONS.map((des) => (<option key={des} value={des}>{des}</option>))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
                  <select value={linkData.department} onChange={e => setLinkData({ ...linkData, department: e.target.value })} className="w-full border border-slate-300 rounded-lg px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all text-sm bg-white cursor-pointer">
                    {DEPARTMENT_OPTIONS.map((dept) => (<option key={dept} value={dept}>{dept}</option>))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Office Location</label>
                  <input type="text" required placeholder="e.g. Gurugram" value={linkData.location} onChange={e => setLinkData({ ...linkData, location: e.target.value })} className="w-full border border-slate-300 rounded-lg px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all text-sm" />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button type="button" onClick={() => setShowLinkModal(false)} className="px-5 py-2.5 text-sm font-medium text-slate-600 cursor-pointer bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={isSendingLink} className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg transition-colors flex items-center gap-2 shadow-sm disabled:opacity-70 cursor-pointer">
                  {isSendingLink ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}
                  {isSendingLink ? "Sending..." : "Send Link"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DELETE CONFIRMATION MODAL ── */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 text-center animate-in fade-in zoom-in-95 duration-200">
            <div className="mx-auto w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center mb-4 cursor-pointer">
              <Trash2 className="text-rose-600 " size={24} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Delete Application?</h3>
            <p className="text-sm text-slate-500 mb-6">
              Are you sure you want to delete <span className="font-semibold text-slate-700">{deleteTarget?.name}</span>? This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 py-2.5 bg-slate-100 text-slate-700 font-medium rounded-lg hover:bg-slate-200 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteApplication}
                disabled={isDeleting}
                className="flex-1 py-2.5 bg-rose-600 text-white font-medium rounded-lg hover:bg-rose-700 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {isDeleting ? <Loader2 className="animate-spin" size={16} /> : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}