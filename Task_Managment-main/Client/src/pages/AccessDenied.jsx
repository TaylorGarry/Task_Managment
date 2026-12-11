import React from "react";
import { Link } from "react-router-dom";

const AccessDenied = () => <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
  <section className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
    <p className="text-sm font-bold uppercase tracking-widest text-rose-600">403</p>
    <h1 className="mt-2 text-2xl font-bold text-slate-900">Access denied</h1>
    <p className="mt-3 text-sm text-slate-600">You don’t have permission to access this page.</p>
    <Link to="/" className="mt-6 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Return to home</Link>
  </section>
</main>;

export default AccessDenied;
