import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, LoaderCircle, UserCircle } from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

async function request(path) {
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'include' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The request could not be completed');
  return result;
}

export default function UserProfile({ user }) {
  const { userId } = useParams();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    request(`/profile/users/${encodeURIComponent(userId)}`)
      .then((result) => { if (active) setProfile(result); })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link
        to={user.role === 'Admin' ? '/admin' : '/feed'}
        className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-700 hover:text-indigo-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to {user.role === 'Admin' ? 'admin dashboard' : 'dashboard'}
      </Link>
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Account details</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">User profile</h1>
      </header>
      {error && <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {loading ? (
        <div className="flex justify-center py-16 text-indigo-600"><LoaderCircle className="h-7 w-7 animate-spin" /></div>
      ) : profile ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col items-center text-center">
            {profile.avatar_url ? (
              <img src={profile.avatar_url} alt={`${profile.username}'s profile`} className="h-28 w-28 rounded-full object-cover ring-4 ring-indigo-50" />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-full bg-indigo-50 text-indigo-500">
                <UserCircle className="h-16 w-16" />
              </div>
            )}
            <h2 className="mt-4 text-lg font-semibold text-slate-900">{profile.username}</h2>
            <p className="text-sm text-slate-500">{profile.college_email}</p>
            <span className="mt-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{profile.role}</span>
          </div>
          {profile.role === 'Student' && (
            <dl className="mx-auto mt-6 grid max-w-md gap-4 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Section</dt>
                <dd className="mt-1 font-semibold text-slate-900">{profile.section || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Semester</dt>
                <dd className="mt-1 font-semibold text-slate-900">{profile.semester || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Year joined</dt>
                <dd className="mt-1 font-semibold text-slate-900">{profile.year_of_joining || '—'}</dd>
              </div>
            </dl>
          )}
        </section>
      ) : null}
    </div>
  );
}
