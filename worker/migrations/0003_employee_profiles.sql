ALTER TABLE users ADD COLUMN duty_in_time TEXT NOT NULL DEFAULT '09:00';
ALTER TABLE users ADD COLUMN duty_out_time TEXT NOT NULL DEFAULT '17:00';
ALTER TABLE users ADD COLUMN reporting_boss_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE attendance_entries ADD COLUMN early_out_reason TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS user_departments (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_id, department_id)
);
CREATE INDEX IF NOT EXISTS idx_user_departments_department ON user_departments(department_id);
CREATE INDEX IF NOT EXISTS idx_users_reporting_boss ON users(reporting_boss_id);
