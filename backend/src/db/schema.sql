-- CampusConnect Database Schema
-- Matches section 11 of the specification

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Authorized Records (CSV upload whitelist)
CREATE TABLE IF NOT EXISTS authorized_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    role VARCHAR(20) NOT NULL CHECK (role IN ('Student', 'Teacher', 'Admin')),
    full_name VARCHAR(150) NOT NULL,
    usn_or_employee_id VARCHAR(50) UNIQUE NOT NULL,
    college_email VARCHAR(150) UNIQUE NOT NULL,
    branch VARCHAR(50),
    semester INT,
    section VARCHAR(10),
    department VARCHAR(50),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
-- 2. Users Table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(50) UNIQUE NOT NULL,
    college_email VARCHAR(150) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('Student', 'Teacher', 'Admin')),
    record_id UUID REFERENCES authorized_records(id) ON DELETE SET NULL,
    avatar_url TEXT,
    bio TEXT,
    section VARCHAR(10),
    semester INT,
    year_of_joining INT,
    is_verified BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS section VARCHAR(10);
ALTER TABLE users ADD COLUMN IF NOT EXISTS semester INT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS year_of_joining INT;

-- 3. Email Tokens Table (for verification & password resets)
CREATE TABLE IF NOT EXISTS email_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL,
    purpose VARCHAR(20) NOT NULL CHECK (purpose IN ('verify', 'reset')),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE
);

-- 4. Posts Table (Mandatory Category)
CREATE TABLE IF NOT EXISTS posts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    media_url TEXT NOT NULL,
    media_type VARCHAR(20) NOT NULL CHECK (media_type IN ('image', 'video')),
    caption TEXT,
    category VARCHAR(30) NOT NULL CHECK (category IN ('Dance', 'Singing', 'Painting', 'Technical', 'Photography', 'Others')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Likes Table (Atomic prevention of double-liking)
CREATE TABLE IF NOT EXISTS likes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_post_user_like UNIQUE (post_id, user_id)
);

-- 6. Comments Table
CREATE TABLE IF NOT EXISTS comments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Follows Table
CREATE TABLE IF NOT EXISTS follows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    follower_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    following_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_follower_following UNIQUE (follower_id, following_id)
);

-- 8. Shares Table
CREATE TABLE IF NOT EXISTS shares (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 9. Content Reports Table
CREATE TABLE IF NOT EXISTS content_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    reported_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'dismissed', 'removed')),
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 10. Direct Messaging Conversations Table
CREATE TABLE IF NOT EXISTS conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_conversation_participants UNIQUE (student_id, teacher_id)
);

-- 11. Messages Table
CREATE TABLE IF NOT EXISTS messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    sent_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP WITH TIME ZONE
);

-- 12. Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
    broadcast_id UUID,
    message_id UUID REFERENCES messages(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE;
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS broadcast_id UUID;
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS message_id UUID REFERENCES messages(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS notifications_broadcast_id_idx
    ON notifications (broadcast_id) WHERE broadcast_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS notifications_message_id_idx
    ON notifications (message_id) WHERE message_id IS NOT NULL;

-- 13. Subjects Table
CREATE TABLE IF NOT EXISTS subjects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(20) NOT NULL,
    name VARCHAR(100) NOT NULL,
    branch VARCHAR(50) NOT NULL,
    semester INT NOT NULL,
    teacher_id UUID REFERENCES users(id) ON DELETE SET NULL
);

-- 14. Attendance Table
CREATE TABLE IF NOT EXISTS attendance (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    status VARCHAR(10) NOT NULL CHECK (status IN ('Present', 'Absent')),
    marked_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_student_subject_date UNIQUE (student_id, subject_id, date)
);

-- 15. Rooms Table
CREATE TABLE IF NOT EXISTS rooms (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    room_no VARCHAR(20) UNIQUE NOT NULL,
    building VARCHAR(50) NOT NULL,
    capacity INT NOT NULL
);

-- 16. Events Table
CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(150) NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('Technical', 'Cultural', 'Workshop', 'Notice')),
    date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    venue VARCHAR(100) NOT NULL,
    description TEXT,
    registration_link TEXT,
    brochure_url TEXT,
    branch VARCHAR(50),
    created_by UUID REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE events ADD COLUMN IF NOT EXISTS registration_link TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS brochure_url TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS branch VARCHAR(50);

CREATE TABLE IF NOT EXISTS timetable_uploads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(150) NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('exam', 'test', 'class')),
    batch_year INT,
    semester INT,
    branch VARCHAR(50),
    file_url TEXT NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE timetable_uploads ADD COLUMN IF NOT EXISTS branch VARCHAR(50);
ALTER TABLE timetable_uploads ALTER COLUMN batch_year DROP NOT NULL;
ALTER TABLE timetable_uploads ALTER COLUMN semester DROP NOT NULL;
ALTER TABLE timetable_uploads
    DROP CONSTRAINT IF EXISTS timetable_uploads_batch_year_check;
ALTER TABLE timetable_uploads
    DROP CONSTRAINT IF EXISTS timetable_uploads_semester_check;

-- 17. Schedules Table (Clash Detection Central Hub)
CREATE TABLE IF NOT EXISTS schedule (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    type VARCHAR(30) NOT NULL CHECK (type IN ('exam', 'internal_test', 'class', 'event')),
    title VARCHAR(150) NOT NULL,
    date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
    branch VARCHAR(50),
    semester INT,
    section VARCHAR(10),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT valid_schedule_time CHECK (end_time > start_time)
);

-- Timetable-linked attendance classes and daily sessions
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

-- 18. Exam Seating Table
CREATE TABLE IF NOT EXISTS exam_seating (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    schedule_id UUID NOT NULL REFERENCES schedule(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seat_no VARCHAR(20) NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS exam_seating_schedule_student_unique
    ON exam_seating (schedule_id, student_id);
CREATE UNIQUE INDEX IF NOT EXISTS exam_seating_schedule_seat_unique
    ON exam_seating (schedule_id, LOWER(seat_no));

-- 19. Invigilators Table
CREATE TABLE IF NOT EXISTS invigilators (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    schedule_id UUID NOT NULL REFERENCES schedule(id) ON DELETE CASCADE,
    teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

-- 20. Audit Logs Table
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    target_id UUID,
    details JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS authorized_records_college_email_lower_unique
    ON authorized_records (LOWER(college_email));
CREATE UNIQUE INDEX IF NOT EXISTS authorized_records_employee_id_lower_unique
    ON authorized_records (LOWER(usn_or_employee_id));
CREATE UNIQUE INDEX IF NOT EXISTS users_college_email_lower_unique
    ON users (LOWER(college_email));
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique
    ON users (LOWER(username));

CREATE INDEX IF NOT EXISTS posts_user_created_at_idx
    ON posts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS attendance_student_subject_date_idx
    ON attendance (student_id, subject_id, date);
CREATE INDEX IF NOT EXISTS attendance_subject_date_idx
    ON attendance (subject_id, date);
CREATE INDEX IF NOT EXISTS schedule_room_date_time_idx
    ON schedule (room_id, date, start_time, end_time);
CREATE INDEX IF NOT EXISTS timetable_uploads_batch_semester_type_idx
    ON timetable_uploads (batch_year, semester, type, created_at DESC);
CREATE INDEX IF NOT EXISTS timetable_uploads_branch_type_created_idx
    ON timetable_uploads (branch, type, created_at DESC);
CREATE INDEX IF NOT EXISTS exam_seating_student_schedule_idx
    ON exam_seating (student_id, schedule_id);
CREATE INDEX IF NOT EXISTS comments_post_created_at_idx
    ON comments (post_id, created_at);
