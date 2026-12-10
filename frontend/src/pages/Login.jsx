import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, LoaderCircle } from 'lucide-react';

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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(collegeEmail)) {
      setError('Enter a valid college email address.');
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
    <div className="fixed inset-0 z-30 min-h-screen overflow-y-auto bg-white xl:overflow-hidden xl:bg-transparent">
      <div
        className="absolute inset-0 hidden bg-no-repeat xl:block"
        style={{
          backgroundImage: "url('/images/jnnce-campus.png')",
          backgroundPosition: 'center',
          backgroundSize: '100% 100%'
        }}
        aria-hidden="true"
      />

      <header className="relative z-20 flex h-16 items-center justify-between bg-white px-5 sm:px-8 xl:absolute xl:inset-x-0 xl:top-0 xl:h-[12%] xl:px-[5.2%]">
        <div className="flex items-center gap-3">
          <GraduationCap className="h-10 w-12 shrink-0 text-[#1e1b4b] sm:h-12 sm:w-16" aria-hidden="true" />
          <div>
            <p className="text-base font-bold leading-tight text-slate-900 sm:text-xl xl:text-2xl">
              Campus<span className="text-[#4f46e5]">Connect</span>
            </p>
            <p className="text-xs leading-tight text-slate-600 sm:text-sm">JNNCE Campus Portal</p>
          </div>
        </div>
        <p className="relative flex items-center gap-2 whitespace-nowrap font-[cursive] text-sm italic text-[#1e1b4b] sm:text-lg xl:text-2xl">
          <span className="relative after:absolute after:-bottom-1 after:left-1/4 after:h-[2px] after:w-3/4 after:-rotate-3 after:rounded-full after:bg-indigo-500">
            Together We Grow
          </span>
          <span className="text-2xl not-italic sm:text-3xl">♡</span>
        </p>
      </header>

      <main className="relative isolate flex min-h-[calc(100vh-64px)] items-center overflow-hidden px-5 py-12 sm:px-8 xl:min-h-screen xl:items-stretch xl:px-0 xl:py-0">
        <div
          className="absolute inset-0 bg-no-repeat xl:hidden"
          style={{
            backgroundImage: "url('/images/jnnce-campus.png')",
            backgroundPosition: 'left bottom',
            backgroundSize: 'auto 205%'
          }}
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-white/85 via-white/70 to-white/50 xl:hidden" aria-hidden="true" />

        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-12 xl:absolute xl:inset-0 xl:mx-0 xl:block xl:max-w-none">
          <section className="text-center xl:sr-only">
            <h1 className="whitespace-nowrap text-4xl font-extrabold tracking-tight text-[#1e1b4b] sm:text-5xl">
              Campus<span className="text-[#4f46e5]">Connect</span>
            </h1>
            <p className="mt-4 whitespace-nowrap text-sm font-medium text-slate-700 sm:text-base">
              One Campus. Endless Connections.
            </p>
          </section>

          <div className="w-full max-w-md justify-self-center rounded-2xl border border-white/60 bg-white/90 px-8 py-7 shadow-xl backdrop-blur-md xl:absolute xl:left-[63.5%] xl:top-[28.4%] xl:z-10 xl:flex xl:min-h-[54.9vh] xl:w-[30%] xl:max-w-[450px] xl:flex-col xl:justify-start xl:px-8 xl:pt-[5.4vh] xl:pb-8">
            <h2 className="mb-2 text-center text-2xl font-bold text-slate-900 xl:text-[clamp(1.5rem,2vw,1.9rem)]">Log in to CampusConnect</h2>
            <p className="mb-6 whitespace-nowrap text-center text-xs text-slate-500 sm:text-sm">Use your registered college account.</p>
            <form onSubmit={handleSubmit} className="space-y-4 xl:space-y-5">
              <div>
                <label htmlFor="login-email" className="mb-1 block text-xs font-semibold text-slate-700 xl:text-sm">College email</label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  required
                  maxLength={150}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name.branch@college.edu"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 xl:py-2 xl:text-base"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="mb-1 block text-xs font-semibold text-slate-700 xl:text-sm">Password</label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 xl:py-2 xl:text-base"
                />
              </div>
              {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 xl:py-3 xl:text-base"
              >
                {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {submitting ? 'Logging in...' : 'Log in'}
              </button>
            </form>
            <div className="mt-4 flex flex-col items-center gap-1 text-center text-xs text-slate-500 sm:flex-row sm:justify-center sm:gap-1 xl:text-sm">
              <span>Need to register?</span>
              <Link to="/register" className="font-semibold text-indigo-600">Sign up with college record</Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
