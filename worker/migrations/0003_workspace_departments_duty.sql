-- Additive migration only. Does not alter or delete existing user, role, attendance or task data.
CREATE TABLE IF NOT EXISTS workspace_departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS user_department_assignments (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES workspace_departments(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, department_id)
);
CREATE INDEX IF NOT EXISTS idx_user_department_assignments_department
  ON user_department_assignments(department_id);
CREATE TABLE IF NOT EXISTS user_duty_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  duty_start_time TEXT NOT NULL DEFAULT '11:00',
  duty_end_time TEXT NOT NULL DEFAULT '19:00',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
