import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  Clock3,
  ExternalLink,
  FileText,
  GraduationCap,
  ListFilter,
  MapPin,
  RotateCcw
} from 'lucide-react';
import { formatEventDate } from '../utils/eventDate';
import { BRANCHES } from '../utils/branches';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

async function request(path, signal) {
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'include', signal });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Unable to load campus information');
  return result;
}

function EmptyState({ icon: Icon, title, description, onReset }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center shadow-xs">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{description}</p>
      <button
        type="button"
        onClick={onReset}
        className="mt-4 inline-flex items-center gap-2 rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset filters
      </button>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div aria-hidden="true" className="animate-pulse rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className="h-4 w-2/3 rounded bg-slate-200" />
      <div className="mt-3 h-3 w-1/3 rounded bg-slate-100" />
      <div className="mt-6 h-3 w-4/5 rounded bg-slate-100" />
      <div className="mt-2 h-3 w-1/2 rounded bg-slate-100" />
    </div>
  );
}

export default function CampusDashboard() {
  const [events, setEvents] = useState([]);
  const [timetables, setTimetables] = useState([]);
  const [type, setType] = useState('');
  const [branch, setBranch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const visibleEventCount = type === '' ? events.length : 0;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const query = new URLSearchParams();
    if (type) query.set('type', type);
    if (branch) query.set('branch', branch);
    const eventQuery = new URLSearchParams();
    if (branch) eventQuery.set('branch', branch);
    const queryString = query.toString();
    const eventQueryString = eventQuery.toString();
    Promise.all([
      request(`/events${eventQueryString ? `?${eventQueryString}` : ''}`, controller.signal),
      request(`/timetables${queryString ? `?${queryString}` : ''}`, controller.signal)
    ])
      .then(([eventRows, timetableRows]) => {
        setEvents(eventRows);
        setTimetables(timetableRows);
      })
      .catch((loadError) => {
        if (loadError.name !== 'AbortError') setError(loadError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [type, branch]);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-col gap-5 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-purple-50/70 to-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Campus resources</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Events &amp; timetables</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">Browse college events and branch-specific class and test timetables.</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2" aria-live="polite">
          {loading ? (
            <>
              <span className="h-8 w-24 animate-pulse rounded-full bg-white/80" />
              <span className="h-8 w-28 animate-pulse rounded-full bg-white/80" />
            </>
          ) : (
            <>
              <span className="rounded-full border border-indigo-100 bg-white/80 px-3 py-1.5 text-xs font-semibold text-indigo-700">
                {visibleEventCount} {visibleEventCount === 1 ? 'event' : 'events'}
              </span>
              <span className="rounded-full border border-indigo-100 bg-white/80 px-3 py-1.5 text-xs font-semibold text-indigo-700">
                {timetables.length} {timetables.length === 1 ? 'timetable' : 'timetables'}
              </span>
            </>
          )}
        </div>
      </header>

      <section className="grid gap-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs sm:grid-cols-[auto_1fr_1fr] sm:items-end" aria-label="Filter events and timetables">
        <div className="flex items-center gap-2 pb-1 text-sm font-semibold text-slate-700 sm:pr-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <ListFilter className="h-4 w-4" aria-hidden="true" />
          </span>
          Filter resources
        </div>
        <label className="text-xs font-semibold text-slate-600">
          Type
          <select value={type} onChange={(event) => setType(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30">
            <option value="">All types</option>
            <option value="class">Class</option>
            <option value="test">Test</option>
          </select>
        </label>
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
        <div className="space-y-8" aria-label="Loading campus resources">
          <section className="space-y-4">
            <div className="h-5 w-56 animate-pulse rounded bg-slate-200" />
            <div className="grid gap-4 sm:grid-cols-2">{[1, 2].map((item) => <SkeletonCard key={item} />)}</div>
          </section>
          {type === '' && (
            <section className="space-y-4">
              <div className="h-5 w-40 animate-pulse rounded bg-slate-200" />
              <div className="grid gap-4 md:grid-cols-2">{[1, 2].map((item) => <SkeletonCard key={item} />)}</div>
            </section>
          )}
        </div>
      ) : (
        <>
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Classroom schedules</p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">Class and test timetables</h2>
              </div>
              <span className="text-sm text-slate-500">{timetables.length} available</span>
            </div>
            {timetables.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No timetables found"
                description="There are no class or test timetables for the selected filters."
                onReset={() => { setType(''); setBranch(''); }}
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {timetables.map((item) => (
                  <article key={item.id} className="group rounded-xl border border-slate-200/80 border-l-4 border-l-indigo-400 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-slate-900">{item.title}</h3>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            item.type === 'test' ? 'bg-amber-50 text-amber-700' : 'bg-indigo-50 text-indigo-700'
                          }`}>{item.type}</span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
                            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" /> {item.branch || 'Branch not specified'}
                          </span>
                        </div>
                      </div>
                      <FileText className="h-5 w-5 shrink-0 text-indigo-500" aria-hidden="true" />
                    </div>
                    <a href={item.file_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50">
                      View timetable <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                  </article>
                ))}
              </div>
            )}
          </section>

          {type === '' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <CalendarDays className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-600">On campus</p>
                    <h2 className="text-lg font-semibold text-slate-900">College events</h2>
                  </div>
                </div>
                <span className="text-sm text-slate-500">{events.length} published</span>
              </div>
              {events.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No events found"
                  description="No published events match the selected branch."
                  onReset={() => { setType(''); setBranch(''); }}
                />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {events.map((event) => {
                    const category = String(event.type || '').toLowerCase();
                    const categoryClass = category === 'technical'
                      ? 'bg-indigo-50 text-indigo-700'
                      : category === 'cultural'
                        ? 'bg-fuchsia-50 text-fuchsia-700'
                        : category === 'workshop'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-violet-50 text-violet-700';
                    return (
                    <article key={event.id} className="rounded-xl border border-slate-200/80 border-l-4 border-l-violet-400 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <h3 className="font-semibold text-slate-900">{event.title}</h3>
                        <div className="flex flex-wrap gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${categoryClass}`}>{event.type}</span>
                          {event.branch && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                              <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" /> {event.branch}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                        <p className="inline-flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
                          {formatEventDate(event.date, { year: 'numeric', month: 'short', day: 'numeric' })}
                        </p>
                        <p className="inline-flex items-center gap-2">
                          <Clock3 className="h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
                          {event.start_time.slice(0, 5)}
                        </p>
                        <p className="inline-flex items-center gap-2">
                          <MapPin className="h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
                          {event.venue}
                        </p>
                      </div>
                      {event.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{event.description}</p>}
                      <div className="mt-5 flex flex-wrap gap-2">
                        {event.registration_link && (
                          <a href={event.registration_link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700">
                            Register <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          </a>
                        )}
                        {event.brochure_url && (
                          <a href={event.brochure_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50">
                            Brochure <FileText className="h-4 w-4" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
