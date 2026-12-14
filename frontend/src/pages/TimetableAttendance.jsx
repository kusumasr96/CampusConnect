import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarDays, CheckCircle2, ClipboardCheck, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import { formatEventDate } from '../utils/eventDate';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const SOCKET_BASE = API_BASE.replace(/\/api\/?$/, '');
const dateOptions = { year: 'numeric', month: 'short', day: 'numeric' };
const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30';

function getLocalDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      ...options
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Unable to reach the server. Check your connection and try again.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const backendError = typeof result?.error === 'string' && result.error.trim();
    const statusDetails = `Request failed with status ${response.status}${response.statusText ? ` (${response.statusText})` : ''}`;
    throw new Error(backendError || statusDetails);
  }
  return result || {};
}

function arrayFromResponse(response, key, label) {
  const payloads = [response, response?.data];
  let rows;
  for (const payload of payloads) {
    if (Array.isArray(payload)) {
      rows = payload;
      break;
    }
    if (Array.isArray(payload?.[key])) {
      rows = payload[key];
      break;
    }
  }
  if (!Array.isArray(rows) || rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
    throw new Error(`The server returned an invalid ${label} response.`);
  }
  return rows;
}

function sessionFromResponse(response) {
  const payload = response?.data && typeof response.data === 'object' && !Array.isArray(response.data)
    ? response.data
    : response;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('The server returned an invalid attendance session response.');
  }
  return {
    ...payload,
    students: arrayFromResponse(payload, 'students', 'attendance session')
  };
}

function formatTime(value) {
  return typeof value === 'string' && value.trim() ? value.slice(0, 5) : '--:--';
}

function PercentageBadge({ percentage }) {
  const value = Number(percentage);
  const isLow = value < 75;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
      isLow ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
    }`}>
      {isLow ? <AlertCircle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
      {value.toFixed(2)}%
    </span>
  );
}

function StudentAttendance() {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async (signal) => {
    try {
      const response = await request('/attendance/student/summary', { signal });
      const rows = arrayFromResponse(response, 'classes', 'attendance summary').map((item) => ({
        ...item,
        history: arrayFromResponse(item, 'history', 'attendance history')
      }));
      setClasses(rows);
      setError('');
    } catch (loadError) {
      if (loadError.name !== 'AbortError') setError(loadError.message);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadSummary(controller.signal)
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadSummary]);

  useEffect(() => {
    const socket = io(SOCKET_BASE, { withCredentials: true });
    const refreshAttendance = (notification) => {
      if (notification?.type === 'LOW_ATTENDANCE') loadSummary();
    };
    socket.on('new_notification', refreshAttendance);
    return () => {
      socket.off('new_notification', refreshAttendance);
      socket.disconnect();
    };
  }, [loadSummary]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Academics</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">My attendance</h1>
        <p className="mt-1 text-sm text-slate-500">Subject-wise attendance and class-by-class history.</p>
      </header>
      {error && <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {loading ? (
        <div className="flex justify-center py-16 text-indigo-600"><LoaderCircle className="h-7 w-7 animate-spin" /></div>
      ) : classes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          You are not enrolled in any timetable attendance classes yet.
        </p>
      ) : (
        <div className="space-y-4">
          {classes.map((item) => (
            <article key={item.class_id} className={`rounded-2xl border bg-white p-5 shadow-sm ${item.low_attendance ? 'border-rose-200' : 'border-slate-200'}`}>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <h2 className="font-semibold text-slate-900">{item.subject}{item.section ? ` · Section ${item.section}` : ''}</h2>
                  <p className="mt-1 text-sm text-slate-500">Teacher: {item.teacher_name}</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-500">
                    <CalendarDays className="h-4 w-4" />
                    {item.day_of_week} · {formatTime(item.start_time)}–{formatTime(item.end_time)}
                  </p>
                </div>
                <div className="sm:text-right">
                  <PercentageBadge percentage={item.attendance_percentage} />
                  <p className="mt-2 text-sm text-slate-600">
                    Attended {item.attended_classes} of {item.total_classes} classes
                  </p>
                  {item.low_attendance && (
                    <p className="mt-1 text-xs font-medium text-rose-700">Below the required 75%</p>
                  )}
                </div>
              </div>
              <section className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-semibold text-slate-800">Session history</h3>
                {item.history.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">No class sessions have been recorded yet.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100">
                    {item.history.map((session) => (
                      <li key={`${item.class_id}-${session.session_date}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                        <span className="text-slate-600">
                          {formatEventDate(session.session_date, dateOptions)} · {formatTime(session.start_time)}–{formatTime(session.end_time)}
                        </span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          session.status === 'PRESENT' || session.status === 'LATE'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}>
                          {session.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function TeacherAttendance() {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [students, setStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [section, setSection] = useState('');
  const [classDate, setClassDate] = useState(getLocalDate);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [savingRoster, setSavingRoster] = useState(false);
  const [attendanceClassId, setAttendanceClassId] = useState('');
  const [attendanceDate, setAttendanceDate] = useState(getLocalDate);
  const [session, setSession] = useState(null);
  const [statuses, setStatuses] = useState({});
  const [sessionLoading, setSessionLoading] = useState(false);
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [lowAttendanceOnly, setLowAttendanceOnly] = useState(false);
  const [lowAttendanceRows, setLowAttendanceRows] = useState([]);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const response = await request('/attendance/teacher/classes');
      setClasses(arrayFromResponse(response, 'classes', 'teacher classes'));
      setError('');
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const controller = new AbortController();
    setStudentsLoading(true);
    const studentPath = `/attendance/teacher/students?search=${encodeURIComponent(studentSearch)}`;
    request(studentPath, { signal: controller.signal })
      .then((studentResponse) => {
        setStudents(arrayFromResponse(studentResponse, 'students', 'student roster'));
      })
      .catch((loadError) => {
        if (loadError.name !== 'AbortError') setError(loadError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setStudentsLoading(false);
      });
    return () => controller.abort();
  }, [modalOpen, editingClass, studentSearch]);

  useEffect(() => {
    if (!attendanceClassId) {
      setSession(null);
      return undefined;
    }
    const controller = new AbortController();
    setSessionLoading(true);
    setError('');
    request(`/attendance/teacher/classes/${encodeURIComponent(attendanceClassId)}/session?date=${encodeURIComponent(attendanceDate)}`, {
      signal: controller.signal
    })
      .then((result) => {
        const attendanceSession = sessionFromResponse(result);
        setSession(attendanceSession);
        setStatuses(Object.fromEntries(attendanceSession.students.map((student) => [student.student_id, student.status])));
      })
      .catch((loadError) => {
        if (loadError.name !== 'AbortError') setError(loadError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setSessionLoading(false);
      });
    return () => controller.abort();
  }, [attendanceClassId, attendanceDate]);

  useEffect(() => {
    if (!lowAttendanceOnly) return undefined;
    let active = true;
    setAnalyticsLoading(true);
    Promise.all(classes.map(async (item) => {
      const result = await request(`/attendance/teacher/classes/${encodeURIComponent(item.id)}/analytics?below75=true`);
      return arrayFromResponse(result, 'students', 'attendance analytics')
        .map((student) => ({ ...student, class_id: item.id, subject: item.subject, section: item.section }));
    }))
      .then((rows) => {
        if (active) setLowAttendanceRows(rows.flat());
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setAnalyticsLoading(false);
      });
    return () => { active = false; };
  }, [lowAttendanceOnly, classes]);

  const activeClass = useMemo(
    () => classes.find((item) => item.id === attendanceClassId),
    [classes, attendanceClassId]
  );

  const openNewRoster = () => {
    setEditingClass(null);
    setSubject('');
    setSection('');
    setClassDate(getLocalDate());
    setStartTime('');
    setEndTime('');
    setStudentSearch('');
    setSelectedStudentIds([]);
    setRosterLoading(false);
    setError('');
    setModalOpen(true);
  };

  const openRosterEditor = async (item) => {
    setEditingClass(item);
    setSubject(item.subject);
    setSection(item.section || '');
    setStudentSearch('');
    setSelectedStudentIds([]);
    setRosterLoading(true);
    setError('');
    setModalOpen(true);
    try {
      const result = await request(`/attendance/teacher/classes/${encodeURIComponent(item.id)}/session?date=${getLocalDate()}`);
      const attendanceSession = sessionFromResponse(result);
      setSelectedStudentIds(attendanceSession.students.map((student) => student.student_id));
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setRosterLoading(false);
    }
  };

  const toggleStudent = (studentId) => {
    setSelectedStudentIds((current) => current.includes(studentId)
      ? current.filter((id) => id !== studentId)
      : [...current, studentId]);
  };

  const saveRoster = async (event) => {
    event.preventDefault();
    if (!selectedStudentIds.length) {
      setError('Choose at least one student for the class roster.');
      return;
    }
    let createdClass = null;
    setSavingRoster(true);
    setError('');
    setNotice('');
    try {
      if (editingClass) {
        await request(`/attendance/teacher/classes/${encodeURIComponent(editingClass.id)}/students`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentIds: selectedStudentIds })
        });
        setNotice('Class roster updated.');
      } else {
        if (!subject.trim() || !classDate) {
          setError('Enter the subject and class date.');
          return;
        }
        const response = await request('/attendance/teacher/classes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subject_name: subject.trim(),
            class_date: classDate,
            start_time: startTime,
            end_time: endTime,
            section,
            student_ids: selectedStudentIds
          })
        });
        const createdResponse = response?.data && typeof response.data === 'object'
          ? response.data
          : response;
        createdClass = createdResponse?.class && typeof createdResponse.class === 'object'
          ? createdResponse.class
          : createdResponse;
        if (!createdClass?.id) {
          throw new Error('The server did not return the created class ID.');
        }
      }
      setModalOpen(false);
      if (createdClass) {
        setClasses((current) => [createdClass, ...current.filter((item) => item.id !== createdClass.id)]);
        setAttendanceDate(classDate);
        setAttendanceClassId(createdClass.id);
        setNotice('Class roster created. Attendance is ready to mark.');
      }
      await loadClasses();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSavingRoster(false);
    }
  };

  const saveAttendance = async (event) => {
    event.preventDefault();
    if (!session?.students?.length) {
      setError('This class does not have any students in its saved roster.');
      return;
    }
    setSavingAttendance(true);
    setError('');
    setNotice('');
    try {
      await request(`/attendance/teacher/classes/${encodeURIComponent(attendanceClassId)}/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_date: attendanceDate,
          records: session.students.map((student) => ({
            student_id: student.student_id,
            status: statuses[student.student_id] || 'PRESENT'
          }))
        })
      });
      setNotice('Attendance saved. Enrolled students’ percentages and alerts are up to date.');
      await loadClasses();
      const response = await request(`/attendance/teacher/classes/${encodeURIComponent(attendanceClassId)}/session?date=${encodeURIComponent(attendanceDate)}`);
      const attendanceSession = sessionFromResponse(response);
      setSession(attendanceSession);
      setStatuses(Object.fromEntries(attendanceSession.students.map((student) => [student.student_id, student.status])));
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSavingAttendance(false);
    }
  };

  const markAllPresent = () => {
    if (!session) return;
    setStatuses(Object.fromEntries(session.students.map((student) => [student.student_id, 'PRESENT'])));
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Academics</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Class attendance</h1>
          <p className="mt-1 text-sm text-slate-500">Set up a class and roster once, then record daily attendance.</p>
        </div>
        <button type="button" onClick={openNewRoster} className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
          New Class Roster
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
          <button type="button" onClick={() => setError('')} className="ml-3 font-semibold underline">Dismiss</button>
        </p>
      )}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-pressed={lowAttendanceOnly}
          onClick={() => { setLowAttendanceOnly((current) => !current); setAttendanceClassId(''); }}
          className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
            lowAttendanceOnly ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-300 bg-white text-slate-700'
          }`}
        >
          {lowAttendanceOnly ? 'Showing: Below 75% Attendance' : 'Filter: Below 75% Attendance'}
        </button>
        {lowAttendanceOnly && <span className="text-xs text-slate-500">Late counts as attended.</span>}
      </div>

      {loading ? (
        <div className="flex justify-center py-12 text-indigo-600"><LoaderCircle className="h-7 w-7 animate-spin" /></div>
      ) : lowAttendanceOnly ? (
        <section className="space-y-4">
          <h2 className="font-semibold text-slate-900">Students below 75%</h2>
          {analyticsLoading ? (
            <div className="flex justify-center py-10 text-indigo-600"><LoaderCircle className="h-6 w-6 animate-spin" /></div>
          ) : lowAttendanceRows.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No students are currently below 75% in your classes.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Class</th><th className="px-4 py-3">Attended</th><th className="px-4 py-3">Attendance</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowAttendanceRows.map((row) => (
                    <tr key={`${row.class_id}-${row.student_id}`}>
                      <td className="px-4 py-3">
                        <Link to={`/profile/users/${encodeURIComponent(row.student_id)}`} className="font-medium text-indigo-700 hover:underline">
                          {row.name}
                        </Link>
                        <p className="text-xs text-slate-500">{row.usn || row.email}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{row.subject}{row.section ? ` · ${row.section}` : ''}</td>
                      <td className="px-4 py-3 text-slate-600">{row.attended_classes} / {row.total_classes}</td>
                      <td className="px-4 py-3"><PercentageBadge percentage={row.attendance_percentage} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : classes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <ClipboardCheck className="mx-auto h-9 w-9 text-slate-400" />
          <h2 className="mt-3 font-semibold text-slate-900">No class rosters yet</h2>
          <p className="mt-1 text-sm text-slate-500">Create a class roster to start taking attendance.</p>
        </div>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {classes.map((item) => (
            <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">{item.subject}{item.section ? ` · Section ${item.section}` : ''}</h2>
                  <p className="mt-1 text-sm text-slate-500">{item.day_of_week} · {formatTime(item.start_time)}–{formatTime(item.end_time)}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.enrolled_student_count} enrolled</p>
                </div>
                {item.below_75_count > 0 && (
                  <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700">
                    {item.below_75_count} below 75%
                  </span>
                )}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => { setAttendanceClassId(item.id); setLowAttendanceOnly(false); }} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
                  Take Attendance
                </button>
                <button type="button" onClick={() => openRosterEditor(item)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                  Edit Roster
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {attendanceClassId && activeClass && !lowAttendanceOnly && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-semibold text-slate-900">Take attendance · {activeClass.subject}</h2>
              <p className="mt-1 text-sm text-slate-500">{activeClass.day_of_week} · {formatTime(activeClass.start_time)}–{formatTime(activeClass.end_time)}</p>
            </div>
            <label className="text-sm font-medium text-slate-700">
              Class date
              <input type="date" value={attendanceDate} onChange={(event) => setAttendanceDate(event.target.value)} className={inputClass} />
            </label>
          </div>
          {sessionLoading ? (
            <div className="flex justify-center py-8 text-indigo-600"><LoaderCircle className="h-6 w-6 animate-spin" /></div>
          ) : session?.students?.length ? (
            <form onSubmit={saveAttendance} className="space-y-3">
              <div className="flex justify-end">
                <button type="button" onClick={markAllPresent} className="rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">
                  Mark All Present
                </button>
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                {session.students.map((student) => (
                  <div key={student.student_id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <Link to={`/profile/users/${encodeURIComponent(student.student_id)}`} className="font-medium text-indigo-700 hover:underline">
                        {student.name}
                      </Link>
                      <p className="text-xs text-slate-500">{student.usn || student.email} · Attended {student.attended_classes}/{student.total_classes}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <PercentageBadge percentage={student.attendance_percentage} />
                      {['PRESENT', 'ABSENT', 'LATE'].map((status) => (
                        <button
                          key={status}
                          type="button"
                          aria-pressed={(statuses[student.student_id] || 'PRESENT') === status}
                          onClick={() => setStatuses((current) => ({ ...current, [student.student_id]: status }))}
                          className={`rounded-md border px-2 py-1 text-xs font-semibold ${
                            (statuses[student.student_id] || 'PRESENT') === status
                              ? status === 'ABSENT' ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-indigo-300 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                          }`}
                        >
                          {status[0] + status.slice(1).toLowerCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <button type="submit" disabled={savingAttendance} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 hover:shadow-md focus-visible:ring-2 focus-visible:ring-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-60">
                {savingAttendance && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {savingAttendance ? 'Saving...' : 'Save Attendance'}
              </button>
            </form>
          ) : (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No students are saved in this class roster.</p>
          )}
        </section>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="roster-dialog-title" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="roster-dialog-title" className="text-lg font-semibold text-slate-900">{editingClass ? 'Edit class roster' : 'New Class Roster'}</h2>
                <p className="mt-1 text-sm text-slate-500">Enter the class details and save its student list once.</p>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close roster dialog" className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100">×</button>
            </div>
            <form onSubmit={saveRoster} className="mt-4 space-y-4">
              {editingClass ? (
                <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                  {editingClass.subject} · {editingClass.day_of_week} · {formatTime(editingClass.start_time)}–{formatTime(editingClass.end_time)}
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm font-medium text-slate-700">
                      Subject name
                      <input
                        value={subject}
                        onChange={(event) => setSubject(event.target.value)}
                        maxLength={150}
                        list="teacher-attendance-subjects"
                        required
                        className={inputClass}
                      />
                      <datalist id="teacher-attendance-subjects">
                        {Array.from(new Set(classes.map((item) => item.subject).filter(Boolean))).map((name) => (
                          <option key={name} value={name} />
                        ))}
                      </datalist>
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Section
                      <input value={section} onChange={(event) => setSection(event.target.value)} maxLength={50} className={inputClass} />
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-sm font-medium text-slate-700">
                      Class date
                      <input type="date" value={classDate} onChange={(event) => setClassDate(event.target.value)} required className={inputClass} />
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Start time
                      <input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} className={inputClass} />
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      End time
                      <input type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} className={inputClass} />
                    </label>
                  </div>
                </>
              )}
              <label className="block text-sm font-medium text-slate-700">
                Search students by name, email, or USN
                <input value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} className={inputClass} />
              </label>
              <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
                {studentsLoading ? (
                  <div className="flex justify-center py-8 text-indigo-600"><LoaderCircle className="h-5 w-5 animate-spin" /></div>
                ) : students.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500">No registered students match this search.</p>
                ) : students.map((student) => (
                  <div key={student.student_id} className="flex items-center gap-3 border-b border-slate-100 px-3 py-2 last:border-b-0 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      aria-label={`Select ${student.name}`}
                      disabled={rosterLoading}
                      checked={selectedStudentIds.includes(student.student_id)}
                      onChange={() => toggleStudent(student.student_id)}
                    />
                    <span className="min-w-0 text-sm">
                      <Link to={`/profile/users/${encodeURIComponent(student.student_id)}`} className="block font-medium text-indigo-700 hover:underline">
                        {student.name}
                      </Link>
                      <span className="block truncate text-xs text-slate-500">{student.usn} · {student.email}</span>
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500">
                {rosterLoading ? 'Loading saved roster...' : `${selectedStudentIds.length} students selected`}
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
                <button
                  type="submit"
                  disabled={savingRoster || rosterLoading || studentsLoading || (!editingClass && (!subject.trim() || !classDate || selectedStudentIds.length === 0))}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 hover:shadow-md focus-visible:ring-2 focus-visible:ring-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingRoster && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {savingRoster ? 'Saving...' : editingClass ? 'Save Roster' : 'Create Class & Roster'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default function TimetableAttendance({ user }) {
  return user?.role === 'Teacher' ? <TeacherAttendance /> : <StudentAttendance />;
}
