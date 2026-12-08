const db = require('../db');

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const validDays = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
const validStatuses = new Set(['PRESENT', 'ABSENT', 'LATE']);
const threshold = 75;

const getLocalDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const isValidDate = (date) => {
  if (typeof date !== 'string' || !datePattern.test(date)) return false;
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === date;
};

const getStudentIds = (ids) => {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500) return null;
  const normalized = ids.map((id) => typeof id === 'string' ? id.trim().toLowerCase() : '');
  if (normalized.some((id) => !uuidPattern.test(id)) || new Set(normalized).size !== normalized.length) {
    return null;
  }
  return normalized;
};

const validStudents = async (queryable, studentIds) => {
  const result = await queryable.query(
    `SELECT u.id
     FROM users u
     JOIN authorized_records ar ON ar.id = u.record_id
     WHERE u.id = ANY($1::uuid[])
       AND u.role = 'Student'
       AND u.is_active = TRUE
       AND ar.role = 'Student'
       AND ar.is_active = TRUE`,
    [studentIds]
  );
  return result.rowCount === studentIds.length;
};

const teacherClass = (classId, teacherId) => db.query(
  `SELECT id, timetable_id, subject, section, day_of_week, start_time, end_time
   FROM attendance_classes
   WHERE id = $1 AND teacher_id = $2`,
  [classId, teacherId]
);

exports.getTeacherTimetableSlots = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT DISTINCT s.id AS timetable_id,
              s.title AS subject,
              s.section,
              CASE EXTRACT(ISODOW FROM s.date)::int
                WHEN 1 THEN 'Monday'
                WHEN 2 THEN 'Tuesday'
                WHEN 3 THEN 'Wednesday'
                WHEN 4 THEN 'Thursday'
                WHEN 5 THEN 'Friday'
                WHEN 6 THEN 'Saturday'
                ELSE 'Sunday'
              END AS day_of_week,
              TO_CHAR(s.start_time, 'HH24:MI') AS start_time,
              TO_CHAR(s.end_time, 'HH24:MI') AS end_time,
              TO_CHAR(s.date, 'YYYY-MM-DD') AS timetable_date
       FROM schedule s
       JOIN invigilators i ON i.schedule_id = s.id
       WHERE s.type = 'class'
         AND i.teacher_id = $1
         AND NOT EXISTS (
           SELECT 1
           FROM attendance_classes ac
           WHERE ac.timetable_id = s.id
             AND ac.teacher_id = $1
         )
       ORDER BY timetable_date, start_time, subject`,
      [req.user.id]
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Fetch Teacher Timetable Slots Error:', error);
    return res.status(500).json({ error: 'Failed to fetch timetable class slots' });
  }
};

exports.getTeacherClasses = async (req, res) => {
  try {
    const result = await db.query(
      `WITH student_stats AS (
         SELECT roster.class_id,
                roster.student_id,
                COUNT(DISTINCT session.id)::int AS total_classes,
                COUNT(DISTINCT session.id) FILTER (
                  WHERE record.status IN ('PRESENT', 'LATE')
                )::int AS attended_classes
         FROM attendance_class_students roster
         LEFT JOIN attendance_sessions session ON session.class_id = roster.class_id
         LEFT JOIN attendance_records record
           ON record.session_id = session.id
          AND record.student_id = roster.student_id
         GROUP BY roster.class_id, roster.student_id
       )
       SELECT class.id, class.timetable_id, class.subject, class.section,
              class.day_of_week, class.start_time, class.end_time,
              COUNT(stats.student_id)::int AS enrolled_student_count,
              COUNT(stats.student_id) FILTER (
                WHERE stats.total_classes > 0
                  AND stats.attended_classes::numeric / stats.total_classes < 0.75
              )::int AS below_75_count
       FROM attendance_classes class
       LEFT JOIN student_stats stats ON stats.class_id = class.id
       WHERE class.teacher_id = $1
       GROUP BY class.id
       ORDER BY class.created_at DESC, class.subject`,
      [req.user.id]
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Fetch Teacher Attendance Classes Error:', error);
    return res.status(500).json({ error: 'Failed to fetch attendance classes' });
  }
};

exports.createTeacherClass = async (req, res) => {
  const body = req.body || {};
  const timetableId = body.timetable_id || body.timetableId;
  const studentIds = getStudentIds(body.studentIds || body.student_ids);
  if (body.section !== undefined && body.section !== null && typeof body.section !== 'string') {
    return res.status(400).json({ error: 'Section must be a string' });
  }
  const section = typeof body.section === 'string' && body.section.trim()
    ? body.section.trim()
    : null;
  if (!uuidPattern.test(timetableId || '')) {
    return res.status(400).json({ error: 'Select a valid timetable class slot' });
  }
  if (typeof body.subject !== 'string' || !body.subject.trim() || body.subject.trim().length > 150) {
    return res.status(400).json({ error: 'Subject must contain 1 to 150 characters' });
  }
  if (section && section.length > 50) {
    return res.status(400).json({ error: 'Section must be 50 characters or fewer' });
  }
  if (!studentIds) {
    return res.status(400).json({ error: 'Select between 1 and 500 unique students for the class roster' });
  }

  let client;
  let transactionStarted = false;
  try {
    client = await db.pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const slotResult = await client.query(
      `SELECT s.id, s.section,
              CASE EXTRACT(ISODOW FROM s.date)::int
                WHEN 1 THEN 'Monday'
                WHEN 2 THEN 'Tuesday'
                WHEN 3 THEN 'Wednesday'
                WHEN 4 THEN 'Thursday'
                WHEN 5 THEN 'Friday'
                WHEN 6 THEN 'Saturday'
                ELSE 'Sunday'
              END AS day_of_week,
              TO_CHAR(s.start_time, 'HH24:MI') AS start_time,
              TO_CHAR(s.end_time, 'HH24:MI') AS end_time
       FROM schedule s
       JOIN invigilators i ON i.schedule_id = s.id
       WHERE s.id = $1
         AND s.type = 'class'
         AND i.teacher_id = $2
       FOR SHARE OF s`,
      [timetableId, req.user.id]
    );
    if (slotResult.rowCount === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Assigned timetable class slot not found' });
    }
    if (!await validStudents(client, studentIds)) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ error: 'Every selected student must be an active registered student' });
    }

    const slot = slotResult.rows[0];
    if (!validDays.has(slot.day_of_week) ||
        !timePattern.test(slot.start_time) ||
        !timePattern.test(slot.end_time)) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ error: 'The selected timetable slot has an invalid day or time' });
    }
    const result = await client.query(
      `INSERT INTO attendance_classes
         (teacher_id, timetable_id, subject, section, day_of_week, start_time, end_time)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, timetable_id, subject, section, day_of_week, start_time, end_time`,
      [
        req.user.id,
        timetableId,
        body.subject.trim(),
        section || slot.section,
        slot.day_of_week,
        slot.start_time,
        slot.end_time
      ]
    );
    await client.query(
      `INSERT INTO attendance_class_students (class_id, student_id)
       SELECT $1, incoming.student_id
       FROM UNNEST($2::uuid[]) AS incoming(student_id)`,
      [result.rows[0].id, studentIds]
    );
    await client.query('COMMIT');
    transactionStarted = false;
    return res.status(201).json({
      ...result.rows[0],
      enrolled_student_count: studentIds.length,
      below_75_count: 0
    });
  } catch (error) {
    if (transactionStarted && client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Create Attendance Class Rollback Error:', rollbackError);
      }
    }
    if (error.code === '23505') {
      return res.status(409).json({ error: 'An attendance roster already exists for this timetable slot' });
    }
    console.error('Create Attendance Class Error:', error);
    return res.status(500).json({ error: 'Failed to create attendance class' });
  } finally {
    if (client) client.release();
  }
};

exports.getTeacherStudents = async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
  try {
    const result = await db.query(
      `SELECT u.id AS student_id,
              COALESCE(ar.full_name, u.username) AS name,
              u.college_email AS email,
              ar.usn_or_employee_id AS usn,
              ar.section
       FROM users u
       JOIN authorized_records ar ON ar.id = u.record_id
       WHERE u.role = 'Student'
         AND u.is_active = TRUE
         AND ar.role = 'Student'
         AND ar.is_active = TRUE
         AND (
           $1 = ''
           OR ar.full_name ILIKE '%' || $1 || '%'
           OR u.college_email ILIKE '%' || $1 || '%'
           OR ar.usn_or_employee_id ILIKE '%' || $1 || '%'
         )
       ORDER BY ar.full_name, ar.usn_or_employee_id
       LIMIT 100`,
      [search]
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Fetch Teacher Students Error:', error);
    return res.status(500).json({ error: 'Failed to fetch students' });
  }
};

exports.updateTeacherRoster = async (req, res) => {
  const { classId } = req.params;
  const studentIds = getStudentIds((req.body || {}).studentIds || (req.body || {}).student_ids);
  if (!uuidPattern.test(classId || '')) {
    return res.status(400).json({ error: 'Invalid attendance class ID' });
  }
  if (!studentIds) {
    return res.status(400).json({ error: 'Select between 1 and 500 unique students for the class roster' });
  }

  let client;
  let transactionStarted = false;
  try {
    client = await db.pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const classResult = await client.query(
      `SELECT id FROM attendance_classes
       WHERE id = $1 AND teacher_id = $2
       FOR UPDATE`,
      [classId, req.user.id]
    );
    if (classResult.rowCount === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Attendance class not found' });
    }
    if (!await validStudents(client, studentIds)) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ error: 'Every selected student must be an active registered student' });
    }
    await client.query(
      `DELETE FROM attendance_class_students
       WHERE class_id = $1
         AND NOT (student_id = ANY($2::uuid[]))`,
      [classId, studentIds]
    );
    await client.query(
      `INSERT INTO attendance_class_students (class_id, student_id)
       SELECT $1, incoming.student_id
       FROM UNNEST($2::uuid[]) AS incoming(student_id)
       ON CONFLICT (class_id, student_id) DO NOTHING`,
      [classId, studentIds]
    );
    await client.query('COMMIT');
    transactionStarted = false;
    return res.json({ message: 'Attendance roster updated', enrolled_student_count: studentIds.length });
  } catch (error) {
    if (transactionStarted && client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Update Attendance Roster Rollback Error:', rollbackError);
      }
    }
    console.error('Update Attendance Roster Error:', error);
    return res.status(500).json({ error: 'Failed to update attendance roster' });
  } finally {
    if (client) client.release();
  }
};

exports.getTeacherSession = async (req, res) => {
  const { classId } = req.params;
  const sessionDate = req.query.date || getLocalDate();
  if (!uuidPattern.test(classId || '')) {
    return res.status(400).json({ error: 'Invalid attendance class ID' });
  }
  if (!isValidDate(sessionDate)) {
    return res.status(400).json({ error: 'A valid session date is required (YYYY-MM-DD)' });
  }
  try {
    const classResult = await teacherClass(classId, req.user.id);
    if (classResult.rowCount === 0) {
      return res.status(404).json({ error: 'Attendance class not found' });
    }
    const result = await db.query(
      `SELECT student.id AS student_id,
              COALESCE(ar.full_name, student.username) AS name,
              student.college_email AS email,
              ar.usn_or_employee_id AS usn,
              COALESCE(current_record.status, 'PRESENT') AS status,
              stats.attended_classes,
              stats.total_classes,
              stats.attendance_percentage
       FROM attendance_class_students roster
       JOIN users student ON student.id = roster.student_id
       LEFT JOIN authorized_records ar ON ar.id = student.record_id
       LEFT JOIN attendance_sessions current_session
         ON current_session.class_id = roster.class_id
        AND current_session.session_date = $2::date
       LEFT JOIN attendance_records current_record
         ON current_record.session_id = current_session.id
        AND current_record.student_id = student.id
       CROSS JOIN LATERAL (
         SELECT COUNT(DISTINCT session.id)::int AS total_classes,
                COUNT(DISTINCT session.id) FILTER (
                  WHERE record.status IN ('PRESENT', 'LATE')
                )::int AS attended_classes,
                CASE
                  WHEN COUNT(DISTINCT session.id) = 0 THEN 100.0
                  ELSE ROUND(
                    COUNT(DISTINCT session.id) FILTER (
                      WHERE record.status IN ('PRESENT', 'LATE')
                    )::numeric / COUNT(DISTINCT session.id) * 100,
                    2
                  )::float8
                END AS attendance_percentage
         FROM attendance_sessions session
         LEFT JOIN attendance_records record
           ON record.session_id = session.id
          AND record.student_id = student.id
         WHERE session.class_id = roster.class_id
       ) stats
       WHERE roster.class_id = $1
       ORDER BY ar.full_name NULLS LAST, student.username`,
      [classId, sessionDate]
    );
    return res.json({
      class: classResult.rows[0],
      session_date: sessionDate,
      students: result.rows
    });
  } catch (error) {
    console.error('Fetch Attendance Session Error:', error);
    return res.status(500).json({ error: 'Failed to fetch attendance session' });
  }
};

exports.getTeacherAnalytics = async (req, res) => {
  const { classId } = req.params;
  if (!uuidPattern.test(classId || '')) {
    return res.status(400).json({ error: 'Invalid attendance class ID' });
  }
  try {
    const classResult = await teacherClass(classId, req.user.id);
    if (classResult.rowCount === 0) {
      return res.status(404).json({ error: 'Attendance class not found' });
    }
    const below75 = req.query.below75 === 'true';
    const result = await db.query(
      `SELECT student.id AS student_id,
              COALESCE(ar.full_name, student.username) AS name,
              student.college_email AS email,
              ar.usn_or_employee_id AS usn,
              COUNT(DISTINCT session.id)::int AS total_classes,
              COUNT(DISTINCT session.id) FILTER (
                WHERE record.status IN ('PRESENT', 'LATE')
              )::int AS attended_classes,
              CASE
                WHEN COUNT(DISTINCT session.id) = 0 THEN 100.0
                ELSE ROUND(
                  COUNT(DISTINCT session.id) FILTER (
                    WHERE record.status IN ('PRESENT', 'LATE')
                  )::numeric / COUNT(DISTINCT session.id) * 100,
                  2
                )::float8
              END AS attendance_percentage
       FROM attendance_class_students roster
       JOIN users student ON student.id = roster.student_id
       LEFT JOIN authorized_records ar ON ar.id = student.record_id
       LEFT JOIN attendance_sessions session ON session.class_id = roster.class_id
       LEFT JOIN attendance_records record
         ON record.session_id = session.id
        AND record.student_id = student.id
       WHERE roster.class_id = $1
       GROUP BY student.id, ar.full_name, student.username, student.college_email, ar.usn_or_employee_id
       ${below75
        ? `HAVING COUNT(DISTINCT session.id) > 0
            AND COUNT(DISTINCT session.id) FILTER (
              WHERE record.status IN ('PRESENT', 'LATE')
            )::numeric / COUNT(DISTINCT session.id) < 0.75`
        : ''}
       ORDER BY attendance_percentage, name`,
      [classId]
    );
    return res.json({ class: classResult.rows[0], students: result.rows });
  } catch (error) {
    console.error('Fetch Attendance Analytics Error:', error);
    return res.status(500).json({ error: 'Failed to fetch attendance analytics' });
  }
};

exports.saveTeacherSession = async (req, res) => {
  const { classId } = req.params;
  const body = req.body || {};
  const sessionDate = body.session_date;
  const records = body.records;
  if (!uuidPattern.test(classId || '')) {
    return res.status(400).json({ error: 'Invalid attendance class ID' });
  }
  if (!isValidDate(sessionDate)) {
    return res.status(400).json({ error: 'A valid session date is required (YYYY-MM-DD)' });
  }
  const recordStudentIds = Array.isArray(records)
    ? records.map((record) => (
      record && typeof record.student_id === 'string' ? record.student_id.toLowerCase() : ''
    ))
    : [];
  if (!Array.isArray(records) || records.length === 0 || records.length > 500 ||
      records.some((record) => !record || !uuidPattern.test(record.student_id || '') ||
        !validStatuses.has(record.status)) ||
      new Set(recordStudentIds).size !== records.length) {
    return res.status(400).json({ error: 'Provide unique roster students with PRESENT, ABSENT, or LATE status' });
  }

  let client;
  let transactionStarted = false;
  const notifications = [];
  let responseBody;
  try {
    client = await db.pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const classResult = await client.query(
      `SELECT id, subject, start_time, end_time
       FROM attendance_classes
       WHERE id = $1 AND teacher_id = $2
       FOR UPDATE`,
      [classId, req.user.id]
    );
    if (classResult.rowCount === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Attendance class not found' });
    }
    const attendanceClass = classResult.rows[0];
    const submittedIds = recordStudentIds;
    const rosterResult = await client.query(
      `SELECT student_id
       FROM attendance_class_students
       WHERE class_id = $1
       ORDER BY student_id`,
      [classId]
    );
    const rosterIds = rosterResult.rows.map((row) => row.student_id);
    if (rosterIds.length !== submittedIds.length ||
        rosterIds.some((studentId) => !submittedIds.includes(studentId))) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ error: 'Attendance records must include every current roster student exactly once' });
    }

    const previousStatsResult = await client.query(
      `SELECT roster.student_id,
              COUNT(DISTINCT session.id)::int AS total_classes,
              COUNT(DISTINCT session.id) FILTER (
                WHERE record.status IN ('PRESENT', 'LATE')
              )::int AS attended_classes
       FROM attendance_class_students roster
       LEFT JOIN attendance_sessions session ON session.class_id = roster.class_id
       LEFT JOIN attendance_records record
         ON record.session_id = session.id
        AND record.student_id = roster.student_id
       WHERE roster.class_id = $1
         AND roster.student_id = ANY($2::uuid[])
       GROUP BY roster.student_id`,
      [classId, submittedIds]
    );
    const previousLowAttendance = new Map(previousStatsResult.rows.map((row) => [
      row.student_id,
      Number(row.total_classes) > 0 &&
        Number(row.attended_classes) / Number(row.total_classes) * 100 < threshold
    ]));
    const sessionResult = await client.query(
      `INSERT INTO attendance_sessions (class_id, session_date, start_time, end_time)
       VALUES ($1, $2::date, $3, $4)
       ON CONFLICT (class_id, session_date)
       DO UPDATE SET start_time = EXCLUDED.start_time, end_time = EXCLUDED.end_time
       RETURNING id, TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date, start_time, end_time`,
      [classId, sessionDate, attendanceClass.start_time, attendanceClass.end_time]
    );
    const session = sessionResult.rows[0];
    await client.query(
      `INSERT INTO attendance_records (session_id, student_id, status)
       SELECT $1, incoming.student_id, incoming.status
       FROM UNNEST($2::uuid[], $3::text[]) AS incoming(student_id, status)
       ON CONFLICT (session_id, student_id)
       DO UPDATE SET status = EXCLUDED.status`,
      [session.id, submittedIds, records.map((record) => record.status)]
    );
    const currentStatsResult = await client.query(
      `SELECT roster.student_id,
              COUNT(DISTINCT session.id)::int AS total_classes,
              COUNT(DISTINCT session.id) FILTER (
                WHERE record.status IN ('PRESENT', 'LATE')
              )::int AS attended_classes,
              CASE
                WHEN COUNT(DISTINCT session.id) = 0 THEN 100.0
                ELSE ROUND(
                  COUNT(DISTINCT session.id) FILTER (
                    WHERE record.status IN ('PRESENT', 'LATE')
                  )::numeric / COUNT(DISTINCT session.id) * 100,
                  2
                )::float8
              END AS attendance_percentage
       FROM attendance_class_students roster
       LEFT JOIN attendance_sessions session ON session.class_id = roster.class_id
       LEFT JOIN attendance_records record
         ON record.session_id = session.id
        AND record.student_id = roster.student_id
       WHERE roster.class_id = $1
         AND roster.student_id = ANY($2::uuid[])
       GROUP BY roster.student_id`,
      [classId, submittedIds]
    );
    for (const stats of currentStatsResult.rows) {
      const currentPercentage = Number(stats.attendance_percentage);
      const currentLowAttendance = Number(stats.total_classes) > 0 &&
        Number(stats.attended_classes) / Number(stats.total_classes) * 100 < threshold;
      if (previousLowAttendance.get(stats.student_id) || !currentLowAttendance) continue;
      const message = `Your attendance in ${attendanceClass.subject} dropped to ${currentPercentage.toFixed(2)}% (${stats.attended_classes}/${stats.total_classes} classes), below 75%.`;
      const notificationResult = await client.query(
        `INSERT INTO notifications (user_id, type, message, attendance_session_id)
         VALUES ($1, 'LOW_ATTENDANCE', $2, $3)
         ON CONFLICT DO NOTHING
         RETURNING id, user_id, type, message, is_read, attendance_session_id, created_at`,
        [stats.student_id, message, session.id]
      );
      if (notificationResult.rows[0]) notifications.push(notificationResult.rows[0]);
    }

    await client.query('COMMIT');
    transactionStarted = false;
    responseBody = {
      message: 'Attendance saved successfully',
      session,
      students: currentStatsResult.rows
    };
  } catch (error) {
    if (transactionStarted && client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Save Attendance Rollback Error:', rollbackError);
      }
    }
    console.error('Save Attendance Error:', error);
    return res.status(500).json({ error: 'Failed to save attendance' });
  } finally {
    if (client) client.release();
  }

  const io = req.app && req.app.get('socketio');
  if (io) {
    for (const notification of notifications) {
      io.to(`user_${notification.user_id}`).emit('new_notification', notification);
    }
  }
  return res.json(responseBody);
};

exports.getStudentSummary = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT class.id AS class_id,
              class.subject,
              class.section,
              class.day_of_week,
              class.start_time,
              class.end_time,
              teacher.id AS teacher_id,
              COALESCE(teacher_record.full_name, teacher.username) AS teacher_name,
              COUNT(DISTINCT session.id)::int AS total_classes,
              COUNT(DISTINCT session.id) FILTER (
                WHERE record.status IN ('PRESENT', 'LATE')
              )::int AS attended_classes,
              CASE
                WHEN COUNT(DISTINCT session.id) = 0 THEN 100.0
                ELSE ROUND(
                  COUNT(DISTINCT session.id) FILTER (
                    WHERE record.status IN ('PRESENT', 'LATE')
                  )::numeric / COUNT(DISTINCT session.id) * 100,
                  2
                )::float8
              END AS attendance_percentage,
              (
                COUNT(DISTINCT session.id) > 0
                AND COUNT(DISTINCT session.id) FILTER (
                  WHERE record.status IN ('PRESENT', 'LATE')
                )::numeric / COUNT(DISTINCT session.id) < 0.75
              ) AS low_attendance,
              COALESCE(
                json_agg(
                  json_build_object(
                    'session_date', TO_CHAR(session.session_date, 'YYYY-MM-DD'),
                    'start_time', session.start_time,
                    'end_time', session.end_time,
                    'status', record.status
                  ) ORDER BY session.session_date DESC
                ) FILTER (WHERE session.id IS NOT NULL),
                '[]'::json
              ) AS history
       FROM attendance_class_students roster
       JOIN attendance_classes class ON class.id = roster.class_id
       JOIN users teacher ON teacher.id = class.teacher_id
       LEFT JOIN authorized_records teacher_record ON teacher_record.id = teacher.record_id
       LEFT JOIN attendance_sessions session ON session.class_id = class.id
       LEFT JOIN attendance_records record
         ON record.session_id = session.id
        AND record.student_id = roster.student_id
       WHERE roster.student_id = $1
       GROUP BY class.id, teacher.id, teacher_record.full_name, teacher.username
       ORDER BY class.subject, class.section`,
      [req.user.id]
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Fetch Student Attendance Summary Error:', error);
    return res.status(500).json({ error: 'Failed to fetch attendance summary' });
  }
};
