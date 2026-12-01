PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS departments (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS user_departments (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE, PRIMARY KEY (user_id, department_id));
CREATE INDEX IF NOT EXISTS idx_user_departments_department ON user_departments(department_id);
ALTER TABLE users ADD COLUMN duty_start_time TEXT NOT NULL DEFAULT '11:00';
ALTER TABLE users ADD COLUMN duty_end_time TEXT NOT NULL DEFAULT '19:00';
