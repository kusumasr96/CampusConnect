import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock3, ExternalLink, FileText, LoaderCircle, MapPin, Trash2, Upload } from 'lucide-react';
import { formatEventDate } from '../utils/eventDate';
import { BRANCHES } from '../utils/branches';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...options });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The request could not be completed');
  return result;
}

const emptyForm = {
  title: '',
  type: 'Cultural',
  description: '',
  date: '',
  startTime: '',
  endTime: '',
  venue: '',
  branch: '',
  registrationLink: '',
  brochure: null
};

export default function Events({ isAdmin = false }) {
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadEvents = useCallback(async (signal) => {
    try {
      setEvents(await request('/events', { signal }));
    } catch (loadError) {
      if (loadError.name !== 'AbortError') setError(loadError.message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadEvents(controller.signal);
    return () => controller.abort();
  }, [loadEvents]);

  const submitEvent = async (event) => {
    event.preventDefault();
    if (!form.brochure) {
      setError('Choose a PDF brochure for the event.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      if (key !== 'brochure' && value !== '') body.append(key, value);
    });
    body.append('brochure', form.brochure);
    try {
      const created = await request('/events', { method: 'POST', body });
      setEvents((current) => [...current, created].sort((a, b) => (
        `${a.date}T${a.start_time}`.localeCompare(`${b.date}T${b.start_time}`)
      )));
      setForm(emptyForm);
      event.target.reset();
      setNotice('Event created and published.');
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  };

  const deleteEvent = async (item) => {
    if (!window.confirm(`Delete "${item.title}" event?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(`/events/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      setEvents((current) => current.filter((event) => event.id !== item.id));
      setNotice('Event deleted.');
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <header className="flex flex-col gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-purple-50/70 to-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">{isAdmin ? 'Administration' : 'Teacher tools'}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{isAdmin ? 'Manage college events' : 'College events'}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Create events for students and attach a PDF brochure.</p>
        </div>
        {loading ? (
          <span className="h-8 w-28 animate-pulse rounded-full bg-white/80" aria-hidden="true" />
        ) : (
          <span className="w-fit rounded-full border border-indigo-100 bg-white/80 px-3 py-1.5 text-xs font-semibold text-indigo-700" aria-live="polite">
            {events.length} published {events.length === 1 ? 'event' : 'events'}
          </span>
        )}
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      <form onSubmit={submitEvent} className="grid gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Event title
          <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength={150} required className={inputClass} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Event type
          <select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })} className={inputClass}>
            <option>Cultural</option>
            <option>Technical</option>
            <option>Workshop</option>
            <option>Notice</option>
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Date
          <input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} required className={inputClass} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Venue
          <input value={form.venue} onChange={(event) => setForm({ ...form, venue: event.target.value })} maxLength={100} required className={inputClass} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Branch
          <select value={form.branch} onChange={(event) => setForm({ ...form, branch: event.target.value })} required className={inputClass}>
            <option value="">Select a branch</option>
            {BRANCHES.map((branch) => <option value={branch} key={branch}>{branch}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Start time
          <input type="time" value={form.startTime} onChange={(event) => setForm({ ...form, startTime: event.target.value })} required className={inputClass} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          End time
          <input type="time" value={form.endTime} onChange={(event) => setForm({ ...form, endTime: event.target.value })} required className={inputClass} />
        </label>
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">
          Description
          <textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={5000} rows={4} className={inputClass} />
        </label>
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">
          Registration link
          <input type="url" value={form.registrationLink} onChange={(event) => setForm({ ...form, registrationLink: event.target.value })} placeholder="https://" className={inputClass} />
        </label>
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">
          PDF brochure (max 15 MB)
          <input type="file" accept="application/pdf,.pdf" onChange={(event) => setForm({ ...form, brochure: event.target.files?.[0] || null })} required className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-indigo-700`} />
        </label>
        <div className="sm:col-span-2">
          <button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
            {busy ? 'Publishing...' : 'Create event'}
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><CalendarDays className="h-5 w-5" aria-hidden="true" /></span>
          Published events
        </h2>
        {loading ? (
          <div className="grid gap-3 md:grid-cols-2" aria-label="Loading events">
            {[1, 2].map((item) => (
              <div key={item} aria-hidden="true" className="animate-pulse rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="h-4 w-3/5 rounded bg-slate-200" />
                <div className="mt-4 h-3 w-4/5 rounded bg-slate-100" />
                <div className="mt-2 h-3 w-1/2 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center shadow-xs">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <CalendarDays className="h-6 w-6" aria-hidden="true" />
            </span>
            <h3 className="mt-4 font-semibold text-slate-900">No events published yet</h3>
            <p className="mt-1 text-sm text-slate-500">Create an event above to share it with the campus community.</p>
          </div>
        ) : events.map((item) => {
          const category = String(item.type || '').toLowerCase();
          const categoryClass = category === 'technical'
            ? 'bg-indigo-50 text-indigo-700'
            : category === 'cultural'
              ? 'bg-fuchsia-50 text-fuchsia-700'
              : category === 'workshop'
                ? 'bg-amber-50 text-amber-700'
                : 'bg-violet-50 text-violet-700';
          return (
            <article key={item.id} className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200/80 border-l-4 border-l-violet-400 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-slate-900">{item.title}</h3>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${categoryClass}`}>{item.type}</span>
                  {item.branch && <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{item.branch}</span>}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-500">
                  <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-indigo-500" aria-hidden="true" />{formatEventDate(item.date)}</span>
                  <span className="inline-flex items-center gap-1.5"><Clock3 className="h-4 w-4 text-indigo-500" aria-hidden="true" />{item.start_time.slice(0, 5)}–{item.end_time.slice(0, 5)}</span>
                  <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-indigo-500" aria-hidden="true" />{item.venue}</span>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {item.registration_link && <a href={item.registration_link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700">Register <ExternalLink className="h-4 w-4" aria-hidden="true" /></a>}
                {item.brochure_url && <a href={item.brochure_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"><FileText className="h-4 w-4" aria-hidden="true" /> Brochure</a>}
                {isAdmin && (
                  <button type="button" disabled={busy} onClick={() => deleteEvent(item)} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50">
                    <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
