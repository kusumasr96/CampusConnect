# CampusConnect

CampusConnect is a private college social network and academic activity management system built according to the System Architecture and Functional Specification.

## Key Features
- **CSV-Gated Registration**: Only emails whitelisted in `student.csv`, `teacher.csv`, or `admin.csv` can register.
- **Strict Server-Side RBAC**: Role-based access control tokens (JWT) with separate permissions for Students, Teachers, and Admins.
- **Instagram-Style Talent Feed**: Mandatory media categories (`Dance`, `Singing`, `Painting`, `Technical`, `Photography`, `Others`), likes, and comments.
- **Academic Attendance Engine**: Attendance tracking with real-time automated notifications whenever a student's percentage drops below 75%.
- **Schedules & Seating Allocation**: Private room & seat allocation view for students and automated venue clash checking across rooms and schedules.
- **Role-Based Campus Tools**: Admin account and content management, college-wide notifications, branch-based event and timetable management; teacher event creation and student/teacher private messaging; student/teacher event, timetable, and exam browsing.
## 📂 Project Structure

```text
CampusConnect/
├── backend/
│   ├── src/
│   │   ├── config/          # Database and environment configurations
│   │   ├── controllers/     # Route logic & authentication controllers
│   │   ├── db/              # PostgreSQL connection pool setup
│   │   ├── middleware/      # JWT verification & role-based access guards
│   │   └── routes/          # API endpoint routing definitions
│   ├── .env.example         # Template for required environment variables
│   ├── import-authorized-records.js # Script for importing whitelist CSVs
│   ├── package.json         # Backend dependencies and scripts
│   └── server.js            # Express application entry point
├── frontend/
│   ├── src/
│   │   ├── components/      # Reusable UI components & navigation bars
│   │   ├── pages/           # Student, Teacher, and Admin views
│   │   ├── App.tsx          # Main component with protected routing
│   │   └── main.tsx         # React DOM mounting entry
│   ├── package.json         # Frontend dependencies and scripts
│   └── vite.config.ts       # Vite bundler configuration
└── README.md                # Project documentation
## Setup Instructions

### 1. Database (PostgreSQL)
```bash
cd backend
cp .env.example .env
# Set DB_PASSWORD to your PostgreSQL user's password in .env.
node setup-db.js
```

The setup script applies the schema in `backend/src/db/schema.sql`. When
`DATABASE_URL` is set, it applies the schema to the database named in that URL,
matching the backend API connection. Otherwise, it creates `campusconnect_db`
if needed using the local PostgreSQL settings. For an existing database, rerun
`node setup-db.js` from `backend` to apply additive schema changes.

To allow users to register, import the college-approved roster into the
authorized-records whitelist. Each CSV must have a unique `usn_or_employee_id`
column in addition to the name and email columns:

```csv
name,email,usn_or_employee_id
```

The importer infers each role from the filenames `student.csv`, `teacher.csv`,
and `admin.csv`. It accepts `name`/`email` or the database-style
`full_name`/`college_email` headers, and `usn`, `employee_id`, or
`usn_or_employee_id` for the unique identifier. IDs must be the actual college
USN or employee IDs, not generated values. Put all three CSVs in `backend/` and
run:

```powershell
npm run db:import-authorized-records
```

You can also pass one or more explicit CSV paths to
`node import-authorized-records.js`.
These three files are the authorized-record source of truth. The backend
synchronizes them at startup and when it detects a saved CSV change. Matching
records are updated by email or ID rather than duplicated; records removed from
a CSV are marked inactive (not deleted), preserving database history while
preventing new registrations. Each sync validates all files and uses a
transaction, so invalid rows or conflicts leave the database unchanged. After
the roster contains the correct email and role, register with those exact
values, then log in with the email and password chosen during registration.

### 2. Backend API
```bash
cd backend
npm install
npm run dev
```

### Role-based features

Sign in to use the role-specific dashboard and navigation. Admins can filter
the registered-user directory by role and section, moderate feed posts, review
and delete broadcasts, delete private chat messages, create/delete college
events, and upload/delete branch-specific class, test, and exam timetables. Deleting a broadcast removes
its notification copies for all recipients. Teachers can publish events with
a PDF brochure and start private message threads with students. Students and
teachers can browse events, class/test timetables, and branch-filtered exam
timetables; students can reply only in
teacher-started threads. Attendance tools are available to Students and
Teachers, not Admins. Both students and teachers can update their profile
pictures and use the inbox.

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
`CLOUDINARY_API_SECRET` in `backend/.env` to enable media, timetable, event
brochure, and profile-picture uploads. The database setup script applies the
additive event and timetable-upload schema used by these features.

### 3. Frontend App
```bash
cd frontend
npm install
npm run dev
```
