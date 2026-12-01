CREATE TABLE IF NOT EXISTS attendance_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_date TEXT NOT NULL,
  in_time TEXT NOT NULL,
  out_time TEXT,
  break_minutes INTEGER NOT NULL DEFAULT 0,
  break_reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress','pending','approved','rejected','resubmitted')),
  rejection_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, work_date)
);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_entries(work_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_user ON attendance_entries(user_id, work_date DESC);
