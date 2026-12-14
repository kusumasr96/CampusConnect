import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, LoaderCircle, Upload, UserCircle } from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...options });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The request could not be completed');
  return result;
}

export default function Profile({ user }) {
  const [profile, setProfile] = useState(null);
  const [profileForm, setProfileForm] = useState({ username: '', section: '', semester: '', yearOfJoining: '' });
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    request('/profile/me')
      .then((result) => {
        if (!active) return;
        setProfile(result);
        setProfileForm({
          username: result.username || '',
          section: result.section || '',
          semester: result.semester ? String(result.semester) : '',
          yearOfJoining: result.year_of_joining ? String(result.year_of_joining) : ''
        });
      })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const saveAvatar = async (event) => {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError('');
    setNotice('');
    const body = new FormData();
    body.append('avatar', file);
    try {
      const updatedProfile = await request('/profile/avatar', { method: 'POST', body });
      setProfile((current) => ({ ...current, ...updatedProfile }));
      setFile(null);
      event.target.reset();
      setNotice('Profile picture updated.');
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const saveStudentProfile = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updatedProfile = await request('/profile/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profileForm)
      });
      setProfile((current) => ({ ...current, ...updatedProfile }));
      setProfileForm({
        username: updatedProfile.username || '',
        section: updatedProfile.section || '',
        semester: updatedProfile.semester ? String(updatedProfile.semester) : '',
        yearOfJoining: updatedProfile.year_of_joining ? String(updatedProfile.year_of_joining) : ''
      });
      setEditing(false);
      setNotice('Profile details saved.');
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Account settings</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Your profile</h1>
      </header>
      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
      {notice && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> {notice}
        </p>
      )}
      {loading ? (
        user?.role === 'Student' ? (
          <section aria-label="Loading profile" className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="h-28 animate-pulse rounded-xl bg-gradient-to-r from-indigo-100 to-violet-100" />
            <div className="mt-[-3rem] flex flex-col items-center">
              <div className="h-24 w-24 animate-pulse rounded-full bg-white ring-4 ring-indigo-50" />
              <div className="mt-4 h-4 w-36 animate-pulse rounded bg-slate-200" />
              <div className="mt-2 h-3 w-48 animate-pulse rounded bg-slate-100" />
              <div className="mt-5 h-16 w-full max-w-md animate-pulse rounded-xl bg-slate-50" />
            </div>
          </section>
        ) : (
          <div className="flex justify-center py-16 text-indigo-600"><LoaderCircle className="h-7 w-7 animate-spin" /></div>
        )
      ) : profile ? (
        <section className={`${profile.role === 'Student' ? 'overflow-hidden ' : ''}rounded-2xl border border-slate-200 bg-white p-6 shadow-sm`}>
          {profile.role === 'Student' && (
            <div className="-mx-6 -mt-6 h-32 bg-gradient-to-r from-indigo-500 via-violet-500 to-purple-500" aria-hidden="true" />
          )}
          <div className={`flex flex-col items-center text-center ${profile.role === 'Student' ? 'relative -mt-14' : ''}`}>
            {previewUrl || profile.avatar_url ? (
              <img
                src={previewUrl || profile.avatar_url}
                alt={`${profile.username}'s profile`}
                className={`h-28 w-28 rounded-full object-cover ${
                  profile.role === 'Student' ? 'border-4 border-white bg-white shadow-md ring-2 ring-indigo-100' : 'ring-4 ring-indigo-50'
                }`}
              />
            ) : (
              <div className={`flex h-28 w-28 items-center justify-center rounded-full bg-indigo-50 text-indigo-500 ${
                profile.role === 'Student' ? 'border-4 border-white shadow-md ring-2 ring-indigo-100' : ''
              }`}>
                <UserCircle className="h-16 w-16" />
              </div>
            )}
            <h2 className="mt-4 text-lg font-semibold text-slate-900">{profile.username}</h2>
            <p className="text-sm text-slate-500">{profile.college_email}</p>
            <span className="mt-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{profile.role}</span>
            {profile.role === 'Student' && !editing && (
              <>
                <p className="mt-3 text-sm text-slate-600">
                  Section {profile.section || '—'} · Semester {profile.semester || '—'} · Year joined {profile.year_of_joining || '—'}
                </p>
                <button
                  type="button"
                  onClick={() => { setError(''); setNotice(''); setEditing(true); }}
                  className="mt-4 rounded-lg border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
                >
                  Edit profile
                </button>
              </>
            )}
          </div>
          {profile.role === 'Student' && editing && (
            <form onSubmit={saveStudentProfile} className="mx-auto mt-6 grid max-w-xl gap-4 sm:grid-cols-2">
              <label className="text-left text-sm font-medium text-slate-700">
                Username
                <input value={profileForm.username} onChange={(event) => setProfileForm({ ...profileForm, username: event.target.value })} maxLength={50} required className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
              </label>
              <label className="text-left text-sm font-medium text-slate-700">
                Section
                <input value={profileForm.section} onChange={(event) => setProfileForm({ ...profileForm, section: event.target.value })} maxLength={10} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
              </label>
              <label className="text-left text-sm font-medium text-slate-700">
                Semester
                <select value={profileForm.semester} onChange={(event) => setProfileForm({ ...profileForm, semester: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30">
                  <option value="">Select semester</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((semester) => <option value={semester} key={semester}>{semester}</option>)}
                </select>
              </label>
              <label className="text-left text-sm font-medium text-slate-700">
                Year of joining
                <input type="number" min="1900" max="9999" step="1" value={profileForm.yearOfJoining} onChange={(event) => setProfileForm({ ...profileForm, yearOfJoining: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
              </label>
              <div className="flex gap-2 pt-1 sm:col-span-2">
                <button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60">
                  {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {busy ? 'Saving...' : 'Save changes'}
                </button>
                <button type="button" disabled={busy} onClick={() => {
                  setProfileForm({
                    username: profile.username || '',
                    section: profile.section || '',
                    semester: profile.semester ? String(profile.semester) : '',
                    yearOfJoining: profile.year_of_joining ? String(profile.year_of_joining) : ''
                  });
                  setEditing(false);
                }} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50">
                  Cancel
                </button>
              </div>
            </form>
          )}
          <form onSubmit={saveAvatar} className="mx-auto mt-6 max-w-md space-y-4">
            <label className="block text-sm font-medium text-slate-700">
              Profile picture
              <input
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
                className="mt-2 block w-full rounded-lg border border-slate-300 p-2 text-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-indigo-700"
              />
              <span className="mt-1 block text-xs text-slate-500">JPEG, PNG, GIF or WebP; up to 10 MB.</span>
            </label>
            <button disabled={busy || !file} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
              {busy ? 'Uploading...' : 'Save picture'}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
