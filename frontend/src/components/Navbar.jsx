import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Calendar, GraduationCap, Home, LogOut, Menu, MessageSquare, Shield, UserCircle, X } from 'lucide-react';
import NotificationsBell from './NotificationsBell';

const navigationClass = ({ isActive }) => `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm transition-all duration-200 ${
  isActive
    ? 'bg-indigo-50 font-semibold text-indigo-700'
    : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-indigo-700'
}`;

export default function Navbar({ user, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/90 shadow-xs backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
        <Link to="/feed" onClick={closeMenu} className="flex items-center gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-xl font-bold text-transparent">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 ring-1 ring-indigo-100">
            <GraduationCap className="h-5 w-5 text-indigo-600" aria-hidden="true" />
          </span>
          CampusConnect
        </Link>
        <nav className="hidden items-center gap-2 md:flex" aria-label="Main navigation">
          <NavLink to="/feed" end className={navigationClass}>
            <Home className="h-4 w-4" /> Feed
          </NavLink>
          {['Teacher', 'Student'].includes(user.role) && (
            <NavLink to="/campus" className={navigationClass}>
              Events & timetables
            </NavLink>
          )}
          {['Teacher', 'Student'].includes(user.role) && (
            <NavLink to="/exams" className={navigationClass}>
              <Calendar className="h-4 w-4" /> Exams
            </NavLink>
          )}
          {user.role === 'Teacher' && (
            <NavLink to="/events" className={navigationClass}>
              Teacher tools
            </NavLink>
          )}
          {(user.role === 'Teacher' || user.role === 'Student') && (
            <>
              <Link to="/messages" aria-label="Messages" className="text-slate-600 hover:text-indigo-600">
                <MessageSquare className="h-4 w-4" />
              </Link>
              <Link to="/profile" aria-label="Profile" className="text-slate-600 hover:text-indigo-600">
                <UserCircle className="h-4 w-4" />
              </Link>
            </>
          )}
          {user.role === 'Admin' && (
            <Link to="/admin" aria-label="Admin dashboard" className="text-slate-600 hover:text-indigo-600">
              <Shield className="h-4 w-4" />
            </Link>
          )}
          <div className="flex items-center gap-3 border-l border-slate-200 pl-4">
            <NotificationsBell />
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
              {user.role}
            </span>
            <button type="button" onClick={onLogout} title="Sign out" aria-label="Sign out" className="text-slate-500 transition hover:text-red-600">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </nav>
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {menuOpen && (
        <nav className="space-y-1 border-t border-slate-100 bg-white px-4 py-3 md:hidden" aria-label="Mobile navigation">
          <NavLink to="/feed" end onClick={closeMenu} className={({ isActive }) => `${navigationClass({ isActive })} w-full`}>
            <Home className="h-4 w-4" /> Feed
          </NavLink>
          {['Teacher', 'Student'].includes(user.role) && (
            <NavLink to="/campus" onClick={closeMenu} className={({ isActive }) => `${navigationClass({ isActive })} w-full`}>
              Events & timetables
            </NavLink>
          )}
          {['Teacher', 'Student'].includes(user.role) && (
            <NavLink to="/exams" onClick={closeMenu} className={({ isActive }) => `${navigationClass({ isActive })} w-full`}>
              <Calendar className="h-4 w-4" /> Exams
            </NavLink>
          )}
          {user.role === 'Teacher' && (
            <NavLink to="/events" onClick={closeMenu} className={({ isActive }) => `${navigationClass({ isActive })} w-full`}>
              Teacher tools
            </NavLink>
          )}
          {(user.role === 'Teacher' || user.role === 'Student') && (
            <>
              <Link to="/messages" onClick={closeMenu} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600">
                <MessageSquare className="h-4 w-4" /> Messages
              </Link>
              <Link to="/profile" onClick={closeMenu} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600">
                <UserCircle className="h-4 w-4" /> Profile
              </Link>
            </>
          )}
          {user.role === 'Admin' && (
            <Link to="/admin" onClick={closeMenu} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600">
              <Shield className="h-4 w-4" /> Admin dashboard
            </Link>
          )}
          <div className="flex items-center justify-between border-t border-slate-100 px-3 pt-3">
            <NotificationsBell />
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{user.role}</span>
            <button type="button" onClick={() => { closeMenu(); onLogout(); }} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
