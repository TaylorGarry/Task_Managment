import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { Navigate } from "react-router-dom";
import { Download, Search, RefreshCw, LogOut } from "lucide-react";
import { API_URL, logoutUser } from "../features/slices/authSlice.js";
import { generateEmployeeIdCardSides } from "../utils/idCardGenerator.js";
import { createStoredZip } from "../utils/zipStore.js";
import { getRoleType } from "../utils/roleAccess.js";

const safeFilePart = (value) => String(value || "employee").trim().replace(/[^a-z0-9_-]+/gi, "_");
const normalizeSearchValue = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");

const canvasBlob = (canvas, format) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not export card image")),
    format === "jpg" ? "image/jpeg" : "image/png", 0.95);
});

const combineCardSides = ({ frontCanvas, backCanvas }) => {
  const canvas = document.createElement("canvas");
  canvas.width = frontCanvas.width + 36 + backCanvas.width;
  canvas.height = Math.max(frontCanvas.height, backCanvas.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not combine the card sides");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(frontCanvas, 0, 0);
  context.fillStyle = "#e2e8f0";
  context.fillRect(frontCanvas.width, 0, 36, canvas.height);
  context.drawImage(backCanvas, frontCanvas.width + 36, 0);
  return canvas;
};

const downloadBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const VendorIdCards = () => {
  const user = useSelector((state) => state.auth.user);
  const dispatch = useDispatch();
  const [employees, setEmployees] = useState([]);
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("All");
  const [location, setLocation] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [working, setWorking] = useState("");
  const [progress, setProgress] = useState("");

  const loadEmployees = async () => {
    if (!user?.token) return;
    setLoading(true);
    setError("");
    try {
      const response = await axios.get(`${API_URL}/vendor/id-cards`, {
        headers: { Authorization: `Bearer ${user.token}` },
      });
      setEmployees(Array.isArray(response.data) ? response.data : []);
    } catch (requestError) {
      setError(requestError?.response?.data?.message || "Could not load employee cards");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadEmployees(); }, [user?.token]);

  const departments = useMemo(() => ["All", ...new Set(employees.map((employee) => employee.department).filter(Boolean).sort())], [employees]);
  const filteredEmployees = useMemo(() => {
    const normalizedQuery = normalizeSearchValue(query);
    return employees.filter((employee) => {
      const matchesQuery = !normalizedQuery || [
        employee.realName,
        employee.username,
        employee.empId,
        employee.officeLocation,
      ].some((value) => normalizeSearchValue(value).includes(normalizedQuery));
      const normalizedLocation = String(employee.officeLocation || "").trim().toLowerCase();
      const matchesLocation = location === "All" || normalizedLocation.includes(location.toLowerCase());
      return matchesQuery && (department === "All" || employee.department === department) && matchesLocation;
    });
  }, [employees, query, department, location]);

  if (!user) return <Navigate to="/login" replace />;
  if (getRoleType(user) !== "vendor") return <Navigate to="/dashboard" replace />;

  const imageName = (employee, format) => {
    const name = safeFilePart(employee.realName || employee.username);
    const id = safeFilePart(employee.empId || "no-id");
    return `${id}_${name}_front_back.${format === "jpg" ? "jpg" : "png"}`;
  };

  const downloadOne = async (employee, format) => {
    const key = `${employee._id}-${format}`;
    setWorking(key);
    try {
      const sides = await generateEmployeeIdCardSides(employee);
      const canvas = combineCardSides(sides);
      downloadBlob(await canvasBlob(canvas, format), imageName(employee, format));
    } catch (downloadError) {
      setError(downloadError?.message || "Could not generate this card");
    } finally {
      setWorking("");
    }
  };

  const downloadAll = async (format) => {
    if (!filteredEmployees.length) return;
    setWorking(`all-${format}`);
    setError("");
    const files = [];
    try {
      for (let index = 0; index < filteredEmployees.length; index += 1) {
        const employee = filteredEmployees[index];
        setProgress(`Preparing ${index + 1} of ${filteredEmployees.length}`);
        const sides = await generateEmployeeIdCardSides(employee);
        const combined = combineCardSides(sides);
        const image = await canvasBlob(combined, format);
        files.push({ name: imageName(employee, format), data: await image.arrayBuffer() });
      }
      const archive = createStoredZip(files);
      downloadBlob(archive, `employee_id_cards_${safeFilePart(location)}_${format}.zip`);
    } catch (downloadError) {
      setError(downloadError?.message || "Could not prepare the employee cards");
    } finally {
      setWorking("");
      setProgress("");
    }
  };

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">FD Business Service</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Employee ID Cards</h1>
            <p className="mt-1 text-sm text-slate-500">Each PNG or JPG contains the front and back side by side.</p>
          </div>
          <button onClick={() => dispatch(logoutUser())} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <LogOut size={16} /> Sign out
          </button>
        </header>

        <section className="mb-5 rounded-2xl bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex min-w-56 flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
              <Search size={17} className="text-slate-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, employee ID, or location" className="w-full outline-none" />
            </label>
            <select value={department} onChange={(event) => setDepartment(event.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
              {departments.map((value) => <option key={value}>{value}</option>)}
            </select>
            <select aria-label="Filter by office location" value={location} onChange={(event) => setLocation(event.target.value)} className="rounded-lg border border-slate-200 px-3 py-2">
              <option value="All">All locations</option>
              <option value="SUNCITY">SUNCITY</option>
              <option value="Udyog Vihar">Udyog Vihar</option>
            </select>
            <button onClick={loadEmployees} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><RefreshCw size={16} /> Refresh</button>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-sm text-slate-600">{filteredEmployees.length} employee{filteredEmployees.length === 1 ? "" : "s"}</p>
            <div className="flex flex-wrap gap-2">
              <button disabled={!!working || loading || !filteredEmployees.length} onClick={() => downloadAll("png")} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                <Download size={16} /> Download all cards as PNG ZIP
              </button>
              <button disabled={!!working || loading || !filteredEmployees.length} onClick={() => downloadAll("jpg")} className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                <Download size={16} /> Download all cards as JPG ZIP
              </button>
            </div>
          </div>
          {progress && <p className="mt-3 text-sm text-blue-700">{progress}…</p>}
          {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </section>

        <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Department</th><th className="px-5 py-3">Location</th><th className="px-5 py-3">Complete ID Card</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.map((employee) => (
                  <tr key={employee._id}>
                    <td className="px-5 py-4"><div className="font-semibold text-slate-800">{employee.realName || employee.username}</div><div className="text-xs text-slate-500">{employee.empId || "No employee ID"}</div></td>
                    <td className="px-5 py-4 text-slate-600">{employee.department || "—"}</td>
                    <td className="px-5 py-4 text-slate-600">{employee.officeLocation || "—"}</td>
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        {["png", "jpg"].map((format) => {
                          const key = `${employee._id}-${format}`;
                          return <button key={format} disabled={!!working} onClick={() => downloadOne(employee, format)} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-50">{working === key ? "Preparing…" : `Download ${format.toUpperCase()}`}</button>;
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && !filteredEmployees.length && <tr><td colSpan="4" className="px-5 py-12 text-center text-slate-500">No employees found.</td></tr>}
                {loading && <tr><td colSpan="4" className="px-5 py-12 text-center text-slate-500">Loading employee cards…</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <p className="mt-4 text-xs text-slate-500">Each download contains the front and back together in one image. Bulk downloads include one combined image per employee in the current filter.</p>
      </div>
    </main>
  );
};

export default VendorIdCards;
