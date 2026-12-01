-- UniversalTask D1 Database Schema (universaltask-db)
PRAGMA foreign_keys = OFF;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Employee',
  level TEXT NOT NULL DEFAULT 'L4 - Executive',
  department TEXT NOT NULL DEFAULT 'Operations',
  status TEXT NOT NULL DEFAULT 'Active',
  permissions TEXT NOT NULL DEFAULT '["dashboard","attendance","tasks","todos"]',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT NOT NULL,
  user_name TEXT NOT NULL,
  date TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Present',
  punch_in TEXT,
  punch_out TEXT,
  break_minutes INTEGER NOT NULL DEFAULT 0,
  break_start TEXT,
  status TEXT NOT NULL DEFAULT 'Approved',
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  assigned_to TEXT NOT NULL,
  assigned_uid TEXT NOT NULL,
  created_by TEXT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'One-Time',
  priority TEXT NOT NULL DEFAULT 'High',
  weightage INTEGER NOT NULL DEFAULT 10,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'In Progress',
  approval_status TEXT NOT NULL DEFAULT 'Pending',
  custom_data TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS todos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT NOT NULL,
  title TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Medium',
  due_date TEXT,
  reminder_time TEXT,
  completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_uid TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  ip_address TEXT DEFAULT 'Cloudflare-Edge',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_config (
  config_key TEXT PRIMARY KEY,
  config_value TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Seed Default Master Admin & Sample Users
INSERT OR IGNORE INTO users (uid, name, email, password, role, level, department, status, permissions) VALUES
('UT-001', 'Master Admin', 'admin@universaltask.app', 'admin123', 'Master Admin', 'L1 - Executive Board', 'Command & Control', 'Active', '["dashboard","attendance","tasks","todos","users","audit","master_admin"]'),
('UT-002', 'Aarav Sharma', 'aarav@universaltask.app', 'pass123', 'Manager', 'L2 - Department Head', 'Reporting & Analysis', 'Active', '["dashboard","attendance","tasks","todos","users","audit"]'),
('UT-003', 'Priya Verma', 'priya@universaltask.app', 'pass123', 'Team Lead', 'L3 - Team Lead', 'Operations', 'Active', '["dashboard","attendance","tasks","todos"]'),
('UT-004', 'Rohan Mehta', 'rohan@universaltask.app', 'pass123', 'Employee', 'L4 - Executive', 'Field Execution', 'Active', '["dashboard","attendance","tasks","todos"]');

-- Seed Initial Master Config
INSERT OR IGNORE INTO app_config (config_key, config_value) VALUES
('modules', '[
  {"id":"dashboard","name":"Command Center","icon":"fa-chart-pie","enabled":true,"core":true},
  {"id":"attendance","name":"Attendance Management","icon":"fa-clock","enabled":true,"core":false},
  {"id":"tasks","name":"Task Management","icon":"fa-list-check","enabled":true,"core":false},
  {"id":"todos","name":"To-Do & Reminders","icon":"fa-check-double","enabled":true,"core":false},
  {"id":"users","name":"User Management","icon":"fa-users-gear","enabled":true,"core":false},
  {"id":"audit","name":"Audit Management","icon":"fa-shield-halved","enabled":true,"core":false},
  {"id":"master_admin","name":"Master Admin Studio","icon":"fa-crown","enabled":true,"core":true}
]'),
('custom_fields', '[
  {"id":"cf_1","module":"tasks","label":"Region / Zone","type":"dropdown","options":["North Zone","South Zone","East Zone","West Zone","Central HQ"],"required":true},
  {"id":"cf_2","module":"tasks","label":"Client / Project Code","type":"text","options":[],"required":false},
  {"id":"cf_3","module":"attendance","label":"Shift Type","type":"dropdown","options":["General Shift (09:30 - 18:30)","Morning Shift","Evening Shift","Remote / WFH"],"required":true}
]'),
('hierarchy_levels', '[
  {"id":"lvl_1","rank":1,"name":"L1 - Executive Board","parent":"None","canApprove":true},
  {"id":"lvl_2","rank":2,"name":"L2 - Department Head","parent":"L1 - Executive Board","canApprove":true},
  {"id":"lvl_3","rank":3,"name":"L3 - Team Lead","parent":"L2 - Department Head","canApprove":true},
  {"id":"lvl_4","rank":4,"name":"L4 - Executive","parent":"L3 - Team Lead","canApprove":false}
]'),
('roles', '[
  {"name":"Master Admin","permissions":["dashboard","attendance","tasks","todos","users","audit","master_admin"]},
  {"name":"Manager","permissions":["dashboard","attendance","tasks","todos","users","audit"]},
  {"name":"Team Lead","permissions":["dashboard","attendance","tasks","todos"]},
  {"name":"Employee","permissions":["dashboard","attendance","tasks","todos"]}
]'),
('widgets', '{"kpiAttendance":true,"kpiTasks":true,"kpiApproval":true,"kpiTodos":true,"chartAttendance":true,"chartTasks":true,"calendarWidget":true,"activityFeed":true}'),
('rules', '{"autoApproveLeaves":false,"autoApproveTasks":false,"notifyOnPunch":true,"notifyOnTaskAssign":true,"requireApprovalWeightageAbove":50}');

-- Seed Initial Sample Data
INSERT OR IGNORE INTO tasks (id, title, description, assigned_to, assigned_uid, created_by, frequency, priority, weightage, due_date, status, approval_status, custom_data) VALUES
(1, 'Monthly MIS & KPI Consolidation', 'Compile regional KPI numbers and verify variance across divisions.', 'Aarav Sharma', 'UT-002', 'Master Admin', 'Monthly', 'Critical', 40, '2026-12-05', 'Completed', 'Pending', '{"Region / Zone":"West Zone","Client / Project Code":"HMO-2026"}'),
(2, 'Field Attendance & Roster Audit', 'Verify biometric punch logs and pending leave approvals.', 'Priya Verma', 'UT-003', 'Aarav Sharma', 'Weekly', 'High', 30, '2026-12-03', 'In Progress', 'Pending', '{"Region / Zone":"North Zone","Client / Project Code":"OPS-112"}'),
(3, 'Client Onboarding Compliance Deck', 'Prepare Q4 compliance checklist and executive summary.', 'Rohan Mehta', 'UT-004', 'Priya Verma', 'One-Time', 'Medium', 30, '2026-12-08', 'Completed', 'Approved', '{"Region / Zone":"Central HQ","Client / Project Code":"CL-904"}');

INSERT OR IGNORE INTO todos (id, uid, title, priority, due_date, reminder_time, completed) VALUES
(1, 'UT-001', 'Review Master Admin hierarchy rules for Q1', 'High', '2026-12-01', '16:00', 0),
(2, 'UT-001', 'Approve pending attendance & leave requests', 'Critical', '2026-12-01', '14:30', 0),
(3, 'UT-001', 'Verify Cloudflare D1 backup snapshot', 'Medium', '2026-12-02', '11:00', 1);

INSERT OR IGNORE INTO audit_logs (id, actor_uid, actor_name, module, action, details, ip_address) VALUES
(1, 'UT-001', 'Master Admin', 'System', 'DB_INIT', 'UniversalTask D1 Schema initialized (universaltask-db)', '127.0.0.1'),
(2, 'UT-002', 'Aarav Sharma', 'Tasks', 'TASK_SUBMIT', 'Submitted Monthly MIS & KPI Consolidation for approval', '103.21.54.12');
