BEGIN;

CREATE TABLE IF NOT EXISTS attendance_classes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    timetable_id UUID REFERENCES schedule(id) ON DELETE SET NULL,
    subject TEXT NOT NULL,
    section TEXT,
    day_of_week TEXT NOT NULL CHECK (day_of_week IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')),
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT attendance_classes_timetable_teacher_unique UNIQUE (teacher_id, timetable_id)
);

CREATE TABLE IF NOT EXISTS attendance_class_students (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    class_id UUID NOT NULL REFERENCES attendance_classes(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT attendance_class_students_class_student_unique UNIQUE (class_id, student_id)
);

CREATE TABLE IF NOT EXISTS attendance_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    class_id UUID NOT NULL REFERENCES attendance_classes(id) ON DELETE CASCADE,
    session_date DATE NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT attendance_sessions_class_date_unique UNIQUE (class_id, session_date)
);

CREATE TABLE IF NOT EXISTS attendance_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('PRESENT', 'ABSENT', 'LATE')),
    CONSTRAINT attendance_records_session_student_unique UNIQUE (session_id, student_id)
);

ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS attendance_session_id UUID REFERENCES attendance_sessions(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_low_attendance_session_user_unique
    ON notifications (user_id, attendance_session_id)
    WHERE type = 'LOW_ATTENDANCE' AND attendance_session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS attendance_classes_teacher_created_idx
    ON attendance_classes (teacher_id, created_at DESC);
CREATE INDEX IF NOT EXISTS attendance_class_students_student_idx
    ON attendance_class_students (student_id, class_id);
CREATE INDEX IF NOT EXISTS attendance_sessions_class_date_idx
    ON attendance_sessions (class_id, session_date DESC);
CREATE INDEX IF NOT EXISTS attendance_records_student_session_idx
    ON attendance_records (student_id, session_id);

COMMIT;
