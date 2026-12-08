BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS authorized_records_employee_id_lower_unique
    ON authorized_records (LOWER(usn_or_employee_id));

COMMIT;
