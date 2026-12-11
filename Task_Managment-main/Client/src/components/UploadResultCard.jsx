import React, { useState } from "react";

const valueOf = (row, ...keys) => {
  for (const key of keys) {
    if (row?.[key] !== undefined && row?.[key] !== null && row[key] !== "") return row[key];
  }
  return "—";
};

const CollapsibleList = ({ title, rows = [], color, columns, total }) => {
  const [open, setOpen] = useState(false);
  if (!rows.length) return null;
  const shownTotal = Number.isFinite(Number(total)) ? Number(total) : rows.length;
  return (
    <section className={`mt-4 overflow-hidden rounded-xl border ${color}`}>
      <button type="button" onClick={() => setOpen((value) => !value)} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold">
        <span>{title} ({shownTotal})</span><span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="overflow-x-auto border-t border-current/10">
        <table className="min-w-full text-left text-sm">
          <thead><tr>{columns.map((column) => <th key={column.label} className="px-4 py-2 font-semibold">{column.label}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => <tr key={`${valueOf(row, "empCode", "employeeCode", "employeeId")}-${index}`} className="border-t border-current/10">
            {columns.map((column) => <td key={column.label} className="px-4 py-2">{valueOf(row, ...column.keys)}</td>)}
          </tr>)}</tbody>
        </table>
        {shownTotal > rows.length && <p className="px-4 py-2 text-xs">Showing first {rows.length} of {shownTotal}</p>}
      </div>}
    </section>
  );
};

const UploadResultCard = ({ result, range = false, fromDate = "", toDate = "" }) => {
  if (!result) return null;
  const payload = result?.data && typeof result.data === "object" ? result.data : result;
  const results = payload.results || payload.updated || payload.records || [];
  const errors = payload.errors || payload.failed || [];
  const unmatched = payload.unmatchedEmployees || payload.unmatched || [];
  const stats = payload.summary || payload;
  const updated = stats.updatedCount ?? stats.updated ?? results.length;
  const failed = stats.failedCount ?? stats.failed ?? errors.length;
  const skipped = stats.skippedCount ?? stats.skipped ?? 0;
  const savedRosters = stats.savedRosters ?? stats.savedRosterCount ?? payload.savedRosters ?? 0;

  const resultColumns = [
    { label: "Emp Code", keys: ["empCode", "employeeCode", "code"] },
    { label: "Name", keys: ["name", "employeeName"] },
    { label: "Date", keys: ["date"] },
    { label: "Punch In", keys: ["punchIn", "inTime"] },
    { label: "Punch Out", keys: ["punchOut", "outTime"] },
    { label: "Total Hours", keys: ["totalHours", "hours"] },
  ];
  const errorColumns = [
    { label: "Emp Code", keys: ["empCode", "employeeCode", "code"] },
    { label: "Name", keys: ["name", "employeeName"] },
    { label: "Date", keys: ["date"] },
    { label: "Error", keys: ["error", "message", "reason"] },
  ];

  return <section className="mt-6 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h2 className="text-lg font-semibold text-slate-900">{result.message || payload.message || "Upload completed"}</h2>
        {range && <p className="mt-1 text-sm text-slate-500">{payload.range?.fromDate || payload.fromDate || result.fromDate || fromDate || "—"} → {payload.range?.toDate || payload.toDate || result.toDate || toDate || "—"}</p>}</div>
    </div>
    <div className="mt-4 flex flex-wrap gap-2">
      {[["Updated", updated, "bg-emerald-50 text-emerald-700"], ["Failed", failed, "bg-rose-50 text-rose-700"], ["Skipped", skipped, "bg-amber-50 text-amber-700"], ["Saved Rosters", savedRosters, "bg-blue-50 text-blue-700"]].map(([label, count, style]) =>
        <span key={label} className={`rounded-full px-3 py-1 text-xs font-semibold ${style}`}>{label}: {count}</span>)}
    </div>
    {results.length > 0 && <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
      <table className="min-w-full text-left text-sm"><thead className="bg-slate-50"><tr>{resultColumns.map((col) => <th key={col.label} className="px-4 py-3 font-semibold text-slate-600">{col.label}</th>)}</tr></thead>
        <tbody>{results.map((row, index) => <tr key={`${valueOf(row, "empCode", "employeeCode")}-${index}`} className="border-t border-slate-100">{resultColumns.map((col) => <td key={col.label} className="whitespace-nowrap px-4 py-3 text-slate-700">{valueOf(row, ...col.keys)}</td>)}</tr>)}</tbody>
      </table>
    </div>}
    <CollapsibleList title="Errors" rows={errors} total={payload.totalErrors ?? stats.totalErrors ?? stats.errorCount ?? stats.errorsCount ?? stats.failedCount} color="border-amber-300 bg-amber-50 text-amber-900" columns={errorColumns} />
    <CollapsibleList title="Unmatched Employees" rows={unmatched} total={payload.totalUnmatched ?? stats.totalUnmatched ?? stats.unmatchedCount ?? stats.unmatchedEmployeesCount ?? stats.skippedCount} color="border-rose-300 bg-rose-50 text-rose-900" columns={errorColumns.slice(0, 2)} />
  </section>;
};

export default UploadResultCard;
