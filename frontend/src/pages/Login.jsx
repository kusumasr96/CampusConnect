import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, LoaderCircle } from 'lucide-react';
import { isValidEmailAddress } from '../utils/email';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const VALID_ROLES = ['Student', 'Teacher', 'Admin'];

export default function Login({ onLogin }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    const collegeEmail = email.trim().toLowerCase();
    if (!isValidEmailAddress(collegeEmail)) {
      setError('Enter a valid email address, such as name@gmail.com or name@college.ac.in.');
      return;
    }

    setSubmitting(true);
    try {
      let response;
      try {
        response = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ collegeEmail, password })
        });
      } catch {
        throw new Error('Unable to log in. Please try again.');
      }

      const result = await response.json().catch(() => null);
      if (!response.ok) {
        const backendError = typeof result?.error === 'string' && result.error.trim();
        throw new Error(backendError || `Login failed (${response.status}).`);
      }

      const user = result?.user;
      if (!user?.id || !VALID_ROLES.includes(user.role)) {
        throw new Error('The server returned an invalid account role. Please contact support.');
      }

      // The server stores JWTs in HTTP-only cookies; the browser never handles token values.
      onLogin(user);
      navigate('/dashboard', { replace: true });
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 min-h-screen overflow-y-auto bg-gradient-to-br from-indigo-50 via-[#faf9ff] to-violet-100">
      <div
        className="absolute inset-0 hidden bg-no-repeat lg:block"
        style={{
          backgroundImage: "url('/images/jnnce-campus.png')",
          backgroundPosition: 'center top',
          backgroundSize: 'cover'
        }}
        aria-hidden="true"
      />
      <header className="relative z-10 mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8 lg:hidden">
        <div className="flex items-center gap-3">
          <GraduationCap className="h-9 w-10 shrink-0 text-[#1e1b4b] sm:h-11 sm:w-12" aria-hidden="true" />
          <div>
            <p className="text-base font-bold leading-tight text-slate-900 sm:text-xl">
              Campus<span className="text-[#4f46e5]">Connect</span>
            </p>
            <p className="text-xs leading-tight text-slate-600 sm:text-sm">JNNCE Campus Portal</p>
          </div>
        </div>
        <p className="hidden items-center gap-2 whitespace-nowrap font-[cursive] text-sm italic text-[#1e1b4b] sm:flex sm:text-lg">
          <span className="relative after:absolute after:-bottom-1 after:left-1/4 after:h-[2px] after:w-3/4 after:-rotate-3 after:rounded-full after:bg-indigo-500">
            Together We Grow
          </span>
          <span className="text-2xl not-italic">♡</span>
        </p>
      </header>

      <main className="relative z-10 flex min-h-[calc(100vh-5rem)] items-center justify-center px-4 py-8 sm:px-6 lg:absolute lg:inset-0 lg:min-h-0 lg:items-start lg:justify-start lg:p-0">
        <section className="w-full max-w-md rounded-2xl border border-white bg-white px-6 py-7 shadow-xl shadow-indigo-950/10 sm:px-8 sm:py-8 lg:absolute lg:right-[4%] lg:top-[12%] lg:w-[34%] lg:max-w-[26rem] lg:px-7 lg:py-6">
          <h1 className="text-center text-2xl font-bold text-slate-900 sm:text-3xl lg:text-2xl">Log in to CampusConnect</h1>
          <p className="mb-6 mt-2 text-center text-sm text-slate-500">Use your registered college account.</p>
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div>
                <label htmlFor="login-email" className="mb-1 block text-sm font-semibold text-slate-700">College email</label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  required
                  maxLength={150}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name.branch@college.edu"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="mb-1 block text-sm font-semibold text-slate-700">Password</label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
              {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {submitting ? 'Logging in...' : 'Log in'}
              </button>
          </form>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-1 text-center text-sm text-slate-500">
            <span>Need to register?</span>
            <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-800">Sign up with college record</Link>
          </div>
        </section>
      </main>
    </div>
  );
}
