import React, { useMemo, useState } from "react";
import { Alert, CircularProgress } from "@mui/material";
import { FileSpreadsheet, Trash2, Upload } from "lucide-react";
import XLSX from "xlsx-js-style";
import StyledDatePicker from "../components/StyledDatePicker.jsx";
import UploadResultCard from "../components/UploadResultCard.jsx";
import { uploadPunchTimes } from "../features/slices/rosterSlice.js";

const formatSize = (bytes) => bytes < 1024 * 1024
  ? `${(bytes / 1024).toFixed(1)} KB`
  : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

const normalizePunchReport = async (file) => {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("The workbook does not contain a worksheet.");

  const worksheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
  let employeeCodesFound = 0;

  rows.forEach((row) => {
    const label = String(row[0] || "").trim().toLowerCase();
    if (label.startsWith("department:")) {
      const department = row[2] || row[1] || row[3];
      if (department) row[2] = department;
    }

    if (label.startsWith("emp. code:") || label.startsWith("emp code:")) {
      const empCode = row[2] || row[1] || row[3];
      if (empCode) {
        row[2] = empCode;
        employeeCodesFound += 1;
      }

      const nameLabelIndex = row.findIndex(
        (cell) => String(cell || "").trim().toLowerCase() === "emp. name:"
      );
      if (nameLabelIndex >= 0) {
        const employeeName = row[nameLabelIndex + 1] || row[nameLabelIndex + 2] ||
          row.slice(nameLabelIndex + 1).find((cell) => String(cell || "").trim());
        if (employeeName) row[nameLabelIndex + 1] = employeeName;
      }
    }
  });

  if (!employeeCodesFound) {
    throw new Error("No employee codes were found. Use the roster attendance report format.");
  }

  const normalizedWorkbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(normalizedWorkbook, XLSX.utils.aoa_to_sheet(rows), sheetName);
  const output = XLSX.write(normalizedWorkbook, { bookType: "xlsx", type: "array" });
  const outputName = file.name.replace(/\.xls(x)?$/i, "") + "-upload.xlsx";
  return new File([output], outputName, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
};

const PunchTimeUpload = () => {
  const [tab, setTab] = useState("single");
  const [file, setFile] = useState(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const dateErrors = useMemo(() => ({
    from: tab === "range" && !fromDate ? "Select a start date." : "",
    to: tab === "range" && !toDate ? "Select an end date." : "",
    order: tab === "range" && fromDate && toDate && fromDate > toDate ? "From Date must be on or before To Date." : "",
  }), [tab, fromDate, toDate]);
  const datesValid = tab === "single" || (!dateErrors.from && !dateErrors.to && !dateErrors.order);

  const clearFile = () => {
    setFile(null);
    setResult(null);
    setError("");
  };

  const handleFileChange = (event) => {
    const selected = event.target.files?.[0] || null;
    setResult(null);
    setError("");
    if (selected && !/\.xlsx?$/i.test(selected.name)) {
      setFile(null);
      setError("Choose an Excel file with .xlsx or .xls extension.");
      event.target.value = "";
      return;
    }
    setFile(selected);
  };

  const handleUpload = async () => {
    if (!file || !datesValid || loading || tab === "range") return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const normalizedFile = await normalizePunchReport(file);
      const response = await uploadPunchTimes(normalizedFile);
      setResult(response);
    } catch (uploadError) {
      setError(uploadError?.response?.data?.message || uploadError?.message || "Upload failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-8">
    <div className="mx-auto max-w-5xl">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">Attendance</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Punch Time Upload</h1>
        <p className="mt-2 text-sm text-slate-500">Upload employee punch times from an Excel workbook.</p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-6 flex border-b border-slate-200">
          {[{ id: "single", label: "Single Date" }, { id: "range", label: "Custom Range" }].map((item) =>
            <button key={item.id} type="button" onClick={() => { setTab(item.id); setResult(null); setError(""); }} className={`border-b-2 px-4 py-3 text-sm font-semibold ${tab === item.id ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-800"}`} aria-pressed={tab === item.id}>{item.label}</button>)}
        </div>

        {tab === "range" && <div className="mb-5 grid gap-4 sm:grid-cols-2">
          <div><label className="mb-2 block text-sm font-medium text-slate-700">From Date</label><StyledDatePicker value={fromDate} onChange={setFromDate} placeholder="Choose start date" /><p className="mt-1 text-xs text-rose-600">{dateErrors.from || dateErrors.order}</p></div>
          <div><label className="mb-2 block text-sm font-medium text-slate-700">To Date</label><StyledDatePicker value={toDate} onChange={setToDate} placeholder="Choose end date" minDate={fromDate} /><p className="mt-1 text-xs text-rose-600">{dateErrors.to}</p></div>
          <p className="sm:col-span-2 text-xs text-slate-500">Date-range filtering requires a backend upload route that is currently unavailable.</p>
          <Alert severity="warning" className="sm:col-span-2">The current backend does not register a custom-range upload route. Range uploads are disabled to avoid processing dates outside your selection.</Alert>
        </div>}

        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5">
          <div className="mb-3 flex items-start gap-3"><FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /><div><p className="text-sm font-semibold text-slate-800">Select Excel workbook</p><p className="mt-1 text-xs text-slate-500">Use the roster attendance Excel report format: a “Days” row with date columns, followed by employee blocks containing Emp. Code, Status, InTime, OutTime, and Total rows. Supported files: .xlsx, .xls.</p></div></div>
          {!file ? <input type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" onChange={handleFileChange} className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:font-semibold file:text-blue-700 hover:file:bg-blue-100" /> :
            <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-3">
              <div className="min-w-0"><p className="truncate text-sm font-medium text-slate-800">{file.name}</p><p className="text-xs text-slate-500">{formatSize(file.size)}</p></div>
              <button type="button" onClick={clearFile} aria-label="Clear selected file" className="rounded-md p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={17} /></button>
            </div>}
        </div>

        {error && <Alert severity="error" className="mt-4">{error}</Alert>}
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={handleUpload} disabled={!file || !datesValid || loading || tab === "range"} className="inline-flex min-w-36 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300">
            {loading ? <><CircularProgress size={16} color="inherit" /> Uploading…</> : <><Upload size={16} /> Upload {tab === "single" ? "Date" : "Range"}</>}
          </button>
        </div>
      </section>
      <UploadResultCard result={result} range={tab === "range"} fromDate={fromDate} toDate={toDate} />
    </div>
  </main>;
};

export default PunchTimeUpload;
