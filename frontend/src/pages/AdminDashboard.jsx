import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoaderCircle, MessageSquare, Send, Shield, Trash2, Upload, Users } from 'lucide-react';
import Events from './Events';
import { BRANCHES } from '../utils/branches';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const MESSAGE_PAGE_SIZE = 50;

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The request could not be completed');
  return result;
}

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30';

export default function AdminDashboard() {
  const [users, setUsers] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [timetables, setTimetables] = useState([]);
  const [messages, setMessages] = useState([]);
  const [messageOffset, setMessageOffset] = useState(0);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [activeTab, setActiveTab] = useState('users');
  const [roleFilter, setRoleFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [broadcast, setBroadcast] = useState('');
  const [timetable, setTimetable] = useState({ title: '', type: 'exam', branch: '', file: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const sections = useMemo(
    () => [...new Set(users.map((account) => account.section).filter(Boolean))].sort(),
    [users]
  );
  const filteredUsers = useMemo(
    () => users.filter((account) =>
      (roleFilter === 'all' || account.role === roleFilter) &&
      (sectionFilter === 'all' || account.section === sectionFilter)
    ),
    [users, roleFilter, sectionFilter]
  );

  useEffect(() => {
    let active = true;
    request('/admin/users')
      .then((result) => { if (active) setUsers(result); })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoadingUsers(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const endpoints = {
      broadcast: ['/admin/notifications/broadcasts', setBroadcasts],
      timetables: ['/admin/timetables', setTimetables],
      messages: ['/admin/messages', setMessages]
    };
    const target = endpoints[activeTab];
    if (!target) return undefined;

    let active = true;
    setLoadingItems(true);
    const endpoint = activeTab === 'messages'
      ? `${target[0]}?limit=${MESSAGE_PAGE_SIZE}&offset=0`
      : target[0];
    request(endpoint)
      .then((result) => {
        if (!active) return;
        target[1](result);
        if (activeTab === 'messages') {
          setMessageOffset(result.length);
          setHasMoreMessages(result.length === MESSAGE_PAGE_SIZE);
        }
      })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoadingItems(false); });
    return () => { active = false; };
  }, [activeTab]);

  const sendBroadcast = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const message = broadcast.trim();
    try {
      const result = await request('/admin/notifications/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message })
      });
      setBroadcast('');
      setNotice(`Notification delivered to ${result.deliveredCount} active students and teachers.`);
      if (result.deliveredCount > 0) {
        setBroadcasts((current) => [{
          id: result.broadcastId,
          message,
          created_at: new Date().toISOString(),
          recipient_count: result.deliveredCount
        }, ...current]);
      }
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  };

  const uploadTimetable = async (event) => {
    event.preventDefault();
    if (!timetable.file) {
      setError('Choose a timetable PDF or image.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    const formData = new FormData();
    formData.append('title', timetable.title);
    formData.append('type', timetable.type);
    formData.append('branch', timetable.branch);
    formData.append('file', timetable.file);
    try {
      const created = await request('/admin/timetables', { method: 'POST', body: formData });
      setTimetables((current) => [created, ...current]);
      setTimetable({ title: '', type: 'exam', branch: '', file: null });
      event.target.reset();
      setNotice('Timetable uploaded.');
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  };

  const deleteBroadcast = async (broadcastItem) => {
    if (!window.confirm('Delete this broadcast for all recipients?')) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(`/admin/notifications/broadcasts/${encodeURIComponent(broadcastItem.id)}`, { method: 'DELETE' });
      setBroadcasts((current) => current.filter((item) => item.id !== broadcastItem.id));
      setNotice('Broadcast deleted for all recipients.');
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setBusy(false);
    }
  };

  const deleteTimetable = async (timetableItem) => {
    if (!window.confirm(`Delete "${timetableItem.title}" timetable?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(`/admin/timetables/${encodeURIComponent(timetableItem.id)}`, { method: 'DELETE' });
      setTimetables((current) => current.filter((item) => item.id !== timetableItem.id));
      setNotice('Timetable deleted.');
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setBusy(false);
    }
  };

  const deleteMessage = async (message) => {
    if (!window.confirm('Delete this private chat message for everyone?')) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(`/admin/messages/${encodeURIComponent(message.id)}`, { method: 'DELETE' });
      setMessages((current) => current.filter((item) => item.id !== message.id));
      setMessageOffset((current) => Math.max(0, current - 1));
      setNotice('Chat message deleted.');
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setBusy(false);
    }
  };

  const loadOlderMessages = async () => {
    setLoadingOlderMessages(true);
    setError('');
    try {
      const result = await request(
        `/admin/messages?limit=${MESSAGE_PAGE_SIZE}&offset=${messageOffset}`
      );
      setMessages((current) => [...current, ...result]);
      setMessageOffset((current) => current + result.length);
      setHasMoreMessages(result.length === MESSAGE_PAGE_SIZE);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoadingOlderMessages(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-purple-50/70 to-white p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <Shield className="h-7 w-7 text-indigo-600" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Administration</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Admin dashboard</h1>
          </div>
        </div>
      </header>

      <nav className="flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2" aria-label="Admin dashboard sections">
        {[
          ['users', 'User directory'],
          ['broadcast', 'Broadcast'],
          ['timetables', 'Timetable uploads'],
          ['events', 'Events'],
          ['messages', 'Private messages']
        ].map(([tab, label]) => (
          <button
            type="button"
            key={tab}
            onClick={() => { setActiveTab(tab); setError(''); setNotice(''); }}
            aria-pressed={activeTab === tab}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold ${
              activeTab === tab ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      {activeTab === 'users' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
            <Users className="h-5 w-5 text-indigo-600" />
            <h2 className="font-semibold">Registered accounts ({filteredUsers.length})</h2>
          </div>
          <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">
              Filter by role
              <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className={fieldClass}>
                <option value="all">All roles</option>
                <option value="Student">Students</option>
                <option value="Teacher">Teachers</option>
                <option value="Admin">Admins</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Filter by section
              <select value={sectionFilter} onChange={(event) => setSectionFilter(event.target.value)} className={fieldClass}>
                <option value="all">All sections</option>
                {sections.map((section) => <option key={section} value={section}>{section}</option>)}
              </select>
            </label>
          </div>
          {loadingUsers ? (
            <div className="flex justify-center py-12 text-indigo-600"><LoaderCircle className="h-6 w-6 animate-spin" /></div>
          ) : users.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500">No accounts have registered yet.</p>
          ) : filteredUsers.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500">No accounts match these filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Account</th>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-5 py-3">Role</th>
                    <th className="px-5 py-3">Section</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((account) => (
                    <tr key={account.id}>
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {account.role === 'Admin' ? account.username : (
                          <Link to={`/profile/users/${encodeURIComponent(account.id)}`} className="text-indigo-700 hover:underline">
                            {account.username}
                          </Link>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{account.college_email}</td>
                      <td className="px-5 py-3">{account.role}</td>
                      <td className="px-5 py-3">{account.section || '-'}</td>
                      <td className="px-5 py-3">{account.is_active ? 'Active' : 'Inactive'}</td>
                      <td className="px-5 py-3 text-slate-500">{new Date(account.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'broadcast' && (
        <div className="space-y-5">
          <form onSubmit={sendBroadcast} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h2 className="font-semibold text-slate-900">College-wide notification</h2>
              <p className="mt-1 text-sm text-slate-500">This will create an unread notification for every active student and teacher.</p>
            </div>
            <label className="block text-sm font-medium text-slate-700">
              Message
              <textarea
                value={broadcast}
                onChange={(event) => setBroadcast(event.target.value)}
                maxLength={2000}
                required
                rows={5}
                className={fieldClass}
              />
            </label>
            <button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              {busy ? 'Sending...' : 'Send broadcast'}
            </button>
          </form>

          <section className="space-y-3">
            <h2 className="font-semibold text-slate-900">Sent broadcasts</h2>
            {loadingItems ? (
              <div className="flex justify-center py-8 text-indigo-600"><LoaderCircle className="h-6 w-6 animate-spin" /></div>
            ) : broadcasts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No broadcasts have been sent.</p>
            ) : broadcasts.map((item) => (
              <article key={item.id} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{item.message}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {new Date(item.created_at).toLocaleString()} · Delivered to {item.recipient_count} recipients
                  </p>
                </div>
                <button type="button" disabled={busy} onClick={() => deleteBroadcast(item)} className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              </article>
            ))}
          </section>
        </div>
      )}

      {activeTab === 'timetables' && (
        <div className="space-y-5">
          <form onSubmit={uploadTimetable} className="grid gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:grid-cols-2">
            <div className="sm:col-span-2">
              <h2 className="font-semibold text-slate-900">Upload Timetable</h2>
              <p className="mt-1 text-sm text-slate-500">PDF and common image formats are stored in Cloudinary.</p>
            </div>
            <label className="text-sm font-medium text-slate-700">
              Title
              <input value={timetable.title} onChange={(event) => setTimetable({ ...timetable, title: event.target.value })} maxLength={150} required className={fieldClass} />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Timetable type
              <select value={timetable.type} onChange={(event) => setTimetable({ ...timetable, type: event.target.value })} className={fieldClass}>
                <option value="class">Class</option>
                <option value="test">Test</option>
                <option value="exam">Exam</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Branch
              <select value={timetable.branch} onChange={(event) => setTimetable({ ...timetable, branch: event.target.value })} required className={fieldClass}>
                <option value="">Select a branch</option>
                {BRANCHES.map((branch) => <option value={branch} key={branch}>{branch}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              PDF or image
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/gif,image/webp" onChange={(event) => setTimetable({ ...timetable, file: event.target.files?.[0] || null })} required className={`${fieldClass} file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-indigo-700`} />
            </label>
            <div className="sm:col-span-2">
              <button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60">
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                {busy ? 'Uploading...' : 'Upload timetable'}
              </button>
            </div>
          </form>

          <section className="space-y-3">
            <h2 className="font-semibold text-slate-900">Uploaded timetables</h2>
            {loadingItems ? (
              <div className="grid gap-3 md:grid-cols-2" aria-label="Loading uploaded timetables">
                {[1, 2].map((item) => (
                  <div key={item} aria-hidden="true" className="animate-pulse rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <div className="h-4 w-2/3 rounded bg-slate-200" />
                    <div className="mt-4 h-6 w-1/3 rounded-full bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : timetables.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No timetables uploaded.</p>
            ) : timetables.map((item) => (
              <article key={item.id} className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200/80 border-l-4 border-l-indigo-400 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <a href={item.file_url} target="_blank" rel="noreferrer" className="font-semibold text-indigo-700 hover:underline">{item.title}</a>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold capitalize text-indigo-700">{item.type}</span>
                    <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">{item.branch || 'Branch not specified'}</span>
                  </div>
                </div>
                <button type="button" disabled={busy} onClick={() => deleteTimetable(item)} className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              </article>
            ))}
          </section>
        </div>
      )}

      {activeTab === 'events' && <Events isAdmin />}

      {activeTab === 'messages' && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <MessageSquare className="h-5 w-5 text-indigo-600" /> Private messages
          </h2>
          <p className="text-sm text-slate-500">Admins can remove any message from a Teacher-Student conversation.</p>
          {loadingItems ? (
            <div className="flex justify-center py-8 text-indigo-600"><LoaderCircle className="h-6 w-6 animate-spin" /></div>
          ) : messages.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No private messages to review.</p>
          ) : messages.map((message) => (
            <article key={message.id} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-600">{message.sender_username} to {message.recipient_username}</p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-800">{message.text}</p>
                <p className="mt-2 text-xs text-slate-500">{new Date(message.sent_at).toLocaleString()}</p>
              </div>
              <button type="button" disabled={busy} onClick={() => deleteMessage(message)} className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            </article>
          ))}
          {!loadingItems && hasMoreMessages && (
            <button type="button" disabled={loadingOlderMessages} onClick={loadOlderMessages} className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              {loadingOlderMessages ? 'Loading...' : 'Load older messages'}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
