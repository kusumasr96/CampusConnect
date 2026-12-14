import React, { useEffect, useState } from 'react';
import { CalendarDays, ExternalLink, GraduationCap, ListFilter, RotateCcw } from 'lucide-react';
import { BRANCHES } from '../utils/branches';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

async function getExamTimetables(branch, signal) {
  const query = new URLSearchParams();
  if (branch) query.set('branch', branch);
  const queryString = query.toString();
  const response = await fetch(`${API_BASE}/timetables/exams${queryString ? `?${queryString}` : ''}`, {
    credentials: 'include',
    signal
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Unable to load exam timetables');
  return result;
}

export default function Exams() {
  const [branch, setBranch] = useState('');
  const [timetables, setTimetables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getExamTimetables(branch, controller.signal)
      .then(setTimetables)
      .catch((loadError) => {
        if (loadError.name !== 'AbortError') setError(loadError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [branch]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-purple-50/70 to-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Exam resources</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Exam timetables</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Branch-specific exam schedules uploaded by CampusConnect administrators.</p>
        </div>
        {loading ? (
          <span className="h-8 w-32 animate-pulse rounded-full bg-white/80" aria-hidden="true" />
        ) : (
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-indigo-100 bg-white/80 px-3 py-1.5 text-xs font-semibold text-indigo-700" aria-live="polite">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            {timetables.length} available {timetables.length === 1 ? 'exam' : 'exams'}
          </span>
        )}
      </header>

      <section className="grid gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs sm:grid-cols-[auto_minmax(14rem,24rem)] sm:items-end" aria-label="Filter exam timetables">
        <div className="flex items-center gap-2 pb-1 text-sm font-semibold text-slate-700">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <ListFilter className="h-4 w-4" aria-hidden="true" />
          </span>
          Filter exams
        </div>
        <label className="text-xs font-semibold text-slate-600">
          Branch
          <select value={branch} onChange={(event) => setBranch(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30">
            <option value="">All Branches</option>
            {BRANCHES.map((item) => <option value={item} key={item}>{item}</option>)}
          </select>
        </label>
      </section>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2" aria-label="Loading exam timetables">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} aria-hidden="true" className="animate-pulse rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="h-4 w-2/3 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-1/3 rounded bg-slate-100" />
              <div className="mt-6 h-9 w-28 rounded-lg bg-slate-100" />
            </div>
          ))}
        </div>
      ) : timetables.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center shadow-xs">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <CalendarDays className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-semibold text-slate-900">No exam timetables found</h2>
          <p className="mt-1 text-sm text-slate-500">Try another branch or reset the filter to browse every exam timetable.</p>
          <button type="button" onClick={() => setBranch('')} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50">
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset filter
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {timetables.map((item) => (
            <article key={item.id} className="rounded-xl border border-slate-200/80 border-l-4 border-l-violet-400 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600"><CalendarDays className="h-5 w-5" aria-hidden="true" /></span>
                  <div className="min-w-0">
                    <h2 className="break-words font-semibold text-slate-900">{item.title}</h2>
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
                      <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" /> Exam · {item.branch || 'Branch not specified'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-5">
                <a href={item.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700">
                  View timetable <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
