-- Additive V1.4 migration. Existing users, credentials, sessions and records remain intact.
ALTER TABLE users ADD COLUMN duty_in TEXT NOT NULL DEFAULT '11:00';
ALTER TABLE users ADD COLUMN duty_out TEXT NOT NULL DEFAULT '19:00';
ALTER TABLE users ADD COLUMN manager_id TEXT REFERENCES users(id) ON DELETE SET NULL;
CREATE TABLE IF NOT EXISTS departments (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL UNIQUE,
 active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS user_departments (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
 assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id,department_id)
);
CREATE INDEX IF NOT EXISTS idx_user_departments_department ON user_departments(department_id,user_id);
CREATE TABLE IF NOT EXISTS attendance_entries (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 work_date TEXT NOT NULL,
 in_time TEXT,
 out_time TEXT,
 early_out_reason TEXT,
 break_minutes INTEGER NOT NULL DEFAULT 0,
 break_reason TEXT,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
 review_reason TEXT,
 created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(user_id,work_date)
);
CREATE INDEX IF NOT EXISTS idx_attendance_date_status ON attendance_entries(work_date,status);
