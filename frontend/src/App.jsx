import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Register from './pages/Register';
import Feed from './pages/Feed';
import Attendance from './pages/Attendance';
import Schedule from './pages/Schedule';
import Exams from './pages/Exams';
import AdminDashboard from './pages/AdminDashboard';
import CampusDashboard from './pages/CampusDashboard';
import Events from './pages/Events';
import Inbox from './pages/Inbox';
import Profile from './pages/Profile';
import UserProfile from './pages/UserProfile';
import Navbar from './components/Navbar';

const ROLE_HOME = {
  Student: '/campus',
  Teacher: '/feed',
  Admin: '/admin'
};
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'Unexpected rendering error.'
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Application render error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="mx-auto max-w-xl p-8">
          <section role="alert" className="rounded-xl border border-rose-200 bg-white p-6">
            <h1 className="text-lg font-semibold text-slate-900">This page could not be loaded.</h1>
            <p className="mt-2 text-sm text-slate-600">Reload the page to try again. If the problem continues, contact support.</p>
            {import.meta.env.DEV && (
              <p className="mt-2 break-words text-xs text-rose-700">Error: {this.state.errorMessage}</p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Reload page
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}

const getHomeRoute = (currentUser) => (
  currentUser ? ROLE_HOME[currentUser.role] || '/feed' : '/login'
);

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      signal: controller.signal
    })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (response.status === 401) return null;
        if (!response.ok) throw new Error(result.error || 'Unable to restore your session.');
        return result.user;
      })
      .then((authenticatedUser) => {
        if (authenticatedUser?.id && ROLE_HOME[authenticatedUser.role]) {
          setUser(authenticatedUser);
        }
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setAuthError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAuthLoading(false);
      });

    return () => controller.abort();
  }, []);

  const handleLogin = (authenticatedUser) => {
    setUser(authenticatedUser);
  };
  const handleLogout = async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error('The server could not clear the session cookie.');
      }
    } catch (error) {
      console.error('Logout Error:', error);
    }
    setUser(null);
  };

  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <div className="min-h-screen bg-[#f7f6fc] text-slate-900 font-sans">
          {user && <Navbar user={user} onLogout={handleLogout} />}
          <main className="max-w-5xl mx-auto px-4 py-6">
            {authLoading ? (
              <div className="py-16 text-center text-sm text-slate-500">Checking your session...</div>
            ) : (
              <>
                {authError && <p role="alert" className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{authError}</p>}
                <Routes>
                  <Route path="/login" element={!user ? <Login onLogin={handleLogin} /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/register" element={!user ? <Register /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/feed" element={user ? <Feed user={user} /> : <Navigate to="/login" replace />} />
                  <Route path="/" element={<Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/dashboard" element={<Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/attendance" element={user && ['Teacher', 'Student'].includes(user.role) ? <Attendance user={user} /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/schedule" element={user?.role === 'Student' ? <Schedule user={user} /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/campus" element={user && ['Teacher', 'Student'].includes(user.role) ? <CampusDashboard /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/exams" element={user && ['Teacher', 'Student'].includes(user.role) ? <Exams /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/admin" element={user?.role === 'Admin' ? <AdminDashboard /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/events" element={user?.role === 'Teacher' ? <Events /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/messages" element={user && ['Teacher', 'Student'].includes(user.role) ? <Inbox user={user} /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/profile" element={user && ['Teacher', 'Student'].includes(user.role) ? <Profile user={user} /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="/profile/users/:userId" element={user && ['Teacher', 'Admin'].includes(user.role) ? <UserProfile user={user} /> : <Navigate to={getHomeRoute(user)} replace />} />
                  <Route path="*" element={<Navigate to={getHomeRoute(user)} replace />} />
                </Routes>
              </>
            )}
          </main>
        </div>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
