BEGIN;

ALTER TABLE events ADD COLUMN IF NOT EXISTS branch VARCHAR(50);

ALTER TABLE timetable_uploads ADD COLUMN IF NOT EXISTS branch VARCHAR(50);
ALTER TABLE timetable_uploads ALTER COLUMN batch_year DROP NOT NULL;
ALTER TABLE timetable_uploads ALTER COLUMN semester DROP NOT NULL;
ALTER TABLE timetable_uploads
    DROP CONSTRAINT IF EXISTS timetable_uploads_batch_year_check;
ALTER TABLE timetable_uploads
    DROP CONSTRAINT IF EXISTS timetable_uploads_semester_check;

ALTER TABLE users ADD COLUMN IF NOT EXISTS section VARCHAR(10);
ALTER TABLE users ADD COLUMN IF NOT EXISTS semester INT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS year_of_joining INT;

CREATE INDEX IF NOT EXISTS timetable_uploads_branch_type_created_idx
    ON timetable_uploads (branch, type, created_at DESC);

COMMIT;
