-- V2.2 additive migration. Preserves all existing users, roles and records.
ALTER TABLE users ADD COLUMN duty_start TEXT NOT NULL DEFAULT '11:00';
ALTER TABLE users ADD COLUMN duty_end TEXT NOT NULL DEFAULT '19:00';

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS user_departments (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_id, department_id)
);
CREATE INDEX IF NOT EXISTS idx_user_departments_department ON user_departments(department_id);
