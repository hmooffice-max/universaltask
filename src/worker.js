export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Actor-UID, X-Actor-Name",
    };

    if (method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });

    const getActor = () => ({
      uid: request.headers.get("X-Actor-UID") || "UT-001",
      name: decodeURIComponent(request.headers.get("X-Actor-Name") || "Master Admin"),
      ip: request.headers.get("CF-Connecting-IP") || "Cloudflare-Edge",
    });

    const logAudit = async (module, action, details) => {
      try {
        const actor = getActor();
        await env.DB.prepare(
          "INSERT INTO audit_logs (actor_uid, actor_name, module, action, details, ip_address) VALUES (?, ?, ?, ?, ?, ?)"
        )
          .bind(actor.uid, actor.name, module, action, details, actor.ip)
          .run();
      } catch (e) {
        console.error("Audit log error:", e);
      }
    };

    // Auto-ensure schema exists on first run so there are zero missing-table errors
    const ensureSchema = async () => {
      try {
        await env.DB.prepare("SELECT 1 FROM users LIMIT 1").first();
      } catch (_) {
        const statements = [
          `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT UNIQUE NOT NULL, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'Employee', level TEXT NOT NULL DEFAULT 'L4 - Executive', department TEXT NOT NULL DEFAULT 'Operations', status TEXT NOT NULL DEFAULT 'Active', permissions TEXT NOT NULL DEFAULT '["dashboard","attendance","tasks","todos"]', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
          `CREATE TABLE IF NOT EXISTS attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, user_name TEXT NOT NULL, date TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'Present', punch_in TEXT, punch_out TEXT, break_minutes INTEGER NOT NULL DEFAULT 0, break_start TEXT, status TEXT NOT NULL DEFAULT 'Approved', notes TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
          `CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT, assigned_to TEXT NOT NULL, assigned_uid TEXT NOT NULL, created_by TEXT NOT NULL, frequency TEXT NOT NULL DEFAULT 'One-Time', priority TEXT NOT NULL DEFAULT 'High', weightage INTEGER NOT NULL DEFAULT 10, due_date TEXT, status TEXT NOT NULL DEFAULT 'In Progress', approval_status TEXT NOT NULL DEFAULT 'Pending', custom_data TEXT DEFAULT '{}', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
          `CREATE TABLE IF NOT EXISTS todos (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, title TEXT NOT NULL, priority TEXT NOT NULL DEFAULT 'Medium', due_date TEXT, reminder_time TEXT, completed INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
          `CREATE TABLE IF NOT EXISTS audit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, actor_uid TEXT NOT NULL, actor_name TEXT NOT NULL, module TEXT NOT NULL, action TEXT NOT NULL, details TEXT NOT NULL, ip_address TEXT DEFAULT 'Cloudflare-Edge', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
          `CREATE TABLE IF NOT EXISTS app_config (config_key TEXT PRIMARY KEY, config_value TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
          `INSERT OR IGNORE INTO users (uid, name, email, password, role, level, department, status, permissions) VALUES ('UT-001', 'Master Admin', 'admin@universaltask.app', 'admin123', 'Master Admin', 'L1 - Executive Board', 'Command & Control', 'Active', '["dashboard","attendance","tasks","todos","users","audit","master_admin"]')`,
          `INSERT OR IGNORE INTO users (uid, name, email, password, role, level, department, status, permissions) VALUES ('UT-002', 'Aarav Sharma', 'aarav@universaltask.app', 'pass123', 'Manager', 'L2 - Department Head', 'Reporting & Analysis', 'Active', '["dashboard","attendance","tasks","todos","users","audit"]')`,
          `INSERT OR IGNORE INTO users (uid, name, email, password, role, level, department, status, permissions) VALUES ('UT-003', 'Priya Verma', 'priya@universaltask.app', 'pass123', 'Team Lead', 'L3 - Team Lead', 'Operations', 'Active', '["dashboard","attendance","tasks","todos"]')`,
          `INSERT OR IGNORE INTO users (uid, name, email, password, role, level, department, status, permissions) VALUES ('UT-004', 'Rohan Mehta', 'rohan@universaltask.app', 'pass123', 'Employee', 'L4 - Executive', 'Field Execution', 'Active', '["dashboard","attendance","tasks","todos"]')`,
          `INSERT OR IGNORE INTO app_config (config_key, config_value) VALUES ('modules', '[{"id":"dashboard","name":"Command Center","icon":"fa-chart-pie","enabled":true,"core":true},{"id":"attendance","name":"Attendance Management","icon":"fa-clock","enabled":true,"core":false},{"id":"tasks","name":"Task Management","icon":"fa-list-check","enabled":true,"core":false},{"id":"todos","name":"To-Do & Reminders","icon":"fa-check-double","enabled":true,"core":false},{"id":"users","name":"User Management","icon":"fa-users-gear","enabled":true,"core":false},{"id":"audit","name":"Audit Management","icon":"fa-shield-halved","enabled":true,"core":false},{"id":"master_admin","name":"Master Admin Studio","icon":"fa-crown","enabled":true,"core":true}]')`,
          `INSERT OR IGNORE INTO app_config (config_key, config_value) VALUES ('custom_fields', '[{"id":"cf_1","module":"tasks","label":"Region / Zone","type":"dropdown","options":["North Zone","South Zone","East Zone","West Zone","Central HQ"],"required":true},{"id":"cf_2","module":"tasks","label":"Client / Project Code","type":"text","options":[],"required":false},{"id":"cf_3","module":"attendance","label":"Shift Type","type":"dropdown","options":["General Shift (09:30 - 18:30)","Morning Shift","Evening Shift","Remote / WFH"],"required":true}]')`,
          `INSERT OR IGNORE INTO app_config (config_key, config_value) VALUES ('hierarchy_levels', '[{"id":"lvl_1","rank":1,"name":"L1 - Executive Board","parent":"None","canApprove":true},{"id":"lvl_2","rank":2,"name":"L2 - Department Head","parent":"L1 - Executive Board","canApprove":true},{"id":"lvl_3","rank":3,"name":"L3 - Team Lead","parent":"L2 - Department Head","canApprove":true},{"id":"lvl_4","rank":4,"name":"L4 - Executive","parent":"L3 - Team Lead","canApprove":false}]')`,
          `INSERT OR IGNORE INTO app_config (config_key, config_value) VALUES ('roles', '[{"name":"Master Admin","permissions":["dashboard","attendance","tasks","todos","users","audit","master_admin"]},{"name":"Manager","permissions":["dashboard","attendance","tasks","todos","users","audit"]},{"name":"Team Lead","permissions":["dashboard","attendance","tasks","todos"]},{"name":"Employee","permissions":["dashboard","attendance","tasks","todos"]}]')`,
          `INSERT OR IGNORE INTO app_config (config_key, config_value) VALUES ('widgets', '{"kpiAttendance":true,"kpiTasks":true,"kpiApproval":true,"kpiTodos":true,"chartAttendance":true,"chartTasks":true,"calendarWidget":true,"activityFeed":true}')`,
          `INSERT OR IGNORE INTO app_config (config_key, config_value) VALUES ('rules', '{"autoApproveLeaves":false,"autoApproveTasks":false,"notifyOnPunch":true,"notifyOnTaskAssign":true,"requireApprovalWeightageAbove":50}')`
        ];
        for (const sql of statements) {
          await env.DB.prepare(sql).run();
        }
      }
    };

    try {
      if (path.startsWith("/api/")) {
        await ensureSchema();

        // 1. BOOTSTRAP / ALL INITIAL STATE
        if (path === "/api/bootstrap" && method === "GET") {
          const [usersRes, attRes, tasksRes, todosRes, auditRes, cfgRes] = await Promise.all([
            env.DB.prepare("SELECT id, uid, name, email, role, level, department, status, permissions, created_at FROM users ORDER BY id ASC").all(),
            env.DB.prepare("SELECT * FROM attendance ORDER BY id DESC LIMIT 200").all(),
            env.DB.prepare("SELECT * FROM tasks ORDER BY id DESC").all(),
            env.DB.prepare("SELECT * FROM todos ORDER BY completed ASC, id DESC").all(),
            env.DB.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 250").all(),
            env.DB.prepare("SELECT config_key, config_value FROM app_config").all(),
          ]);

          const config = {};
          for (const row of cfgRes.results || []) {
            try {
              config[row.config_key] = JSON.parse(row.config_value);
            } catch {
              config[row.config_key] = row.config_value;
            }
          }

          const users = (usersRes.results || []).map((u) => {
            try {
              u.permissions = JSON.parse(u.permissions);
            } catch {
              u.permissions = ["dashboard", "attendance", "tasks", "todos"];
            }
            return u;
          });

          const tasks = (tasksRes.results || []).map((t) => {
            try {
              t.custom_data = JSON.parse(t.custom_data || "{}");
            } catch {
              t.custom_data = {};
            }
            return t;
          });

          return json({
            ok: true,
            users,
            attendance: attRes.results || [],
            tasks,
            todos: todosRes.results || [],
            audit_logs: auditRes.results || [],
            config,
          });
        }

        // 2. LOGIN / USER SWITCH
        if (path === "/api/login" && method === "POST") {
          const body = await request.json();
          const user = await env.DB.prepare(
            "SELECT id, uid, name, email, role, level, department, status, permissions FROM users WHERE (email = ? OR uid = ?) AND password = ?"
          )
            .bind(body.identifier, body.identifier, body.password)
            .first();

          if (!user) return json({ ok: false, error: "Invalid credentials" }, 401);
          if (user.status !== "Active") return json({ ok: false, error: "Account is Inactive. Contact Master Admin." }, 403);

          user.permissions = JSON.parse(user.permissions || "[]");
          await env.DB.prepare(
            "INSERT INTO audit_logs (actor_uid, actor_name, module, action, details, ip_address) VALUES (?, ?, 'Auth', 'LOGIN_SUCCESS', ?, ?)"
          )
            .bind(user.uid, user.name, `User ${user.name} (${user.role}) logged in`, request.headers.get("CF-Connecting-IP") || "Cloudflare-Edge")
            .run();

          return json({ ok: true, user });
        }

        // 3. ATTENDANCE ENDPOINTS
        if (path === "/api/attendance" && method === "POST") {
          const body = await request.json();
          const cfgRow = await env.DB.prepare("SELECT config_value FROM app_config WHERE config_key = 'rules'").first();
          const rules = cfgRow ? JSON.parse(cfgRow.config_value) : {};

          const isLeaveOrWeekoff = body.type === "Leave" || body.type === "Weekoff";
          const status = isLeaveOrWeekoff ? (rules.autoApproveLeaves ? "Approved" : "Pending") : "Approved";

          const res = await env.DB.prepare(
            "INSERT INTO attendance (uid, user_name, date, type, punch_in, punch_out, break_minutes, break_start, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
            .bind(
              body.uid,
              body.user_name,
              body.date,
              body.type || "Present",
              body.punch_in || null,
              body.punch_out || null,
              body.break_minutes || 0,
              body.break_start || null,
              status,
              body.notes || ""
            )
            .run();

          await logAudit("Attendance", isLeaveOrWeekoff ? "REQUEST_SUBMITTED" : "PUNCH_IN", `${body.user_name} logged ${body.type} on ${body.date}`);
          return json({ ok: true, id: res.meta.last_row_id, status });
        }

        if (path.startsWith("/api/attendance/") && method === "PUT") {
          const id = path.split("/").pop();
          const body = await request.json();
          const existing = await env.DB.prepare("SELECT * FROM attendance WHERE id = ?").bind(id).first();
          if (!existing) return json({ ok: false, error: "Record not found" }, 404);

          const punchOut = body.punch_out !== undefined ? body.punch_out : existing.punch_out;
          const breakMinutes = body.break_minutes !== undefined ? body.break_minutes : existing.break_minutes;
          const breakStart = body.break_start !== undefined ? body.break_start : existing.break_start;
          const status = body.status !== undefined ? body.status : existing.status;

          await env.DB.prepare(
            "UPDATE attendance SET punch_out = ?, break_minutes = ?, break_start = ?, status = ? WHERE id = ?"
          )
            .bind(punchOut, breakMinutes, breakStart, status, id)
            .run();

          await logAudit("Attendance", body.action_label || "UPDATE_ATTENDANCE", `Updated attendance #${id} (${existing.user_name}) -> Status: ${status}`);
          return json({ ok: true });
        }

        // 4. TASKS ENDPOINTS
        if (path === "/api/tasks" && method === "POST") {
          const body = await request.json();
          const cfgRow = await env.DB.prepare("SELECT config_value FROM app_config WHERE config_key = 'rules'").first();
          const rules = cfgRow ? JSON.parse(cfgRow.config_value) : {};

          const approvalStatus = rules.autoApproveTasks ? "Approved" : "Pending";
          const res = await env.DB.prepare(
            "INSERT INTO tasks (title, description, assigned_to, assigned_uid, created_by, frequency, priority, weightage, due_date, status, approval_status, custom_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
            .bind(
              body.title,
              body.description || "",
              body.assigned_to,
              body.assigned_uid,
              body.created_by || "Master Admin",
              body.frequency || "One-Time",
              body.priority || "High",
              Number(body.weightage || 10),
              body.due_date || "",
              body.status || "In Progress",
              approvalStatus,
              JSON.stringify(body.custom_data || {})
            )
            .run();

          await logAudit("Tasks", "TASK_CREATED", `Created task "${body.title}" assigned to ${body.assigned_to} (${body.weightage}% weightage)`);
          return json({ ok: true, id: res.meta.last_row_id });
        }

        if (path.startsWith("/api/tasks/") && method === "PUT") {
          const id = path.split("/").pop();
          const body = await request.json();
          const existing = await env.DB.prepare("SELECT * FROM tasks WHERE id = ?").bind(id).first();
          if (!existing) return json({ ok: false, error: "Task not found" }, 404);

          const status = body.status ?? existing.status;
          const approvalStatus = body.approval_status ?? existing.approval_status;
          const title = body.title ?? existing.title;
          const priority = body.priority ?? existing.priority;
          const weightage = body.weightage !== undefined ? Number(body.weightage) : existing.weightage;

          await env.DB.prepare(
            "UPDATE tasks SET title = ?, priority = ?, weightage = ?, status = ?, approval_status = ? WHERE id = ?"
          )
            .bind(title, priority, weightage, status, approvalStatus, id)
            .run();

          await logAudit("Tasks", "TASK_UPDATED", `Task "${title}" updated -> Status: ${status}, Approval: ${approvalStatus}`);
          return json({ ok: true });
        }

        if (path.startsWith("/api/tasks/") && method === "DELETE") {
          const id = path.split("/").pop();
          await env.DB.prepare("DELETE FROM tasks WHERE id = ?").bind(id).run();
          await logAudit("Tasks", "TASK_DELETED", `Deleted task ID #${id}`);
          return json({ ok: true });
        }

        // 5. TODOS ENDPOINTS
        if (path === "/api/todos" && method === "POST") {
          const body = await request.json();
          const res = await env.DB.prepare(
            "INSERT INTO todos (uid, title, priority, due_date, reminder_time, completed) VALUES (?, ?, ?, ?, ?, 0)"
          )
            .bind(body.uid || "UT-001", body.title, body.priority || "Medium", body.due_date || "", body.reminder_time || "")
            .run();

          await logAudit("To-Do", "TODO_ADDED", `Added checklist item: "${body.title}"`);
          return json({ ok: true, id: res.meta.last_row_id });
        }

        if (path.startsWith("/api/todos/") && method === "PUT") {
          const id = path.split("/").pop();
          const body = await request.json();
          await env.DB.prepare("UPDATE todos SET completed = ? WHERE id = ?").bind(body.completed ? 1 : 0, id).run();
          await logAudit("To-Do", "TODO_TOGGLED", `Marked to-do #${id} as ${body.completed ? "Completed" : "Open"}`);
          return json({ ok: true });
        }

        if (path.startsWith("/api/todos/") && method === "DELETE") {
          const id = path.split("/").pop();
          await env.DB.prepare("DELETE FROM todos WHERE id = ?").bind(id).run();
          await logAudit("To-Do", "TODO_DELETED", `Deleted to-do #${id}`);
          return json({ ok: true });
        }

        // 6. USER MANAGEMENT ENDPOINTS
        if (path === "/api/users" && method === "POST") {
          const body = await request.json();
          const perms = JSON.stringify(body.permissions || ["dashboard", "attendance", "tasks", "todos"]);
          const res = await env.DB.prepare(
            "INSERT INTO users (uid, name, email, password, role, level, department, status, permissions) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
            .bind(
              body.uid,
              body.name,
              body.email,
              body.password || "pass123",
              body.role || "Employee",
              body.level || "L4 - Executive",
              body.department || "Operations",
              body.status || "Active",
              perms
            )
            .run();

          await logAudit("Users", "USER_CREATED", `Created user ${body.name} (${body.uid}) with role ${body.role}`);
          return json({ ok: true, id: res.meta.last_row_id });
        }

        if (path.startsWith("/api/users/") && method === "PUT") {
          const id = path.split("/").pop();
          const body = await request.json();
          const existing = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
          if (!existing) return json({ ok: false, error: "User not found" }, 404);

          const name = body.name ?? existing.name;
          const uid = body.uid ?? existing.uid;
          const email = body.email ?? existing.email;
          const role = body.role ?? existing.role;
          const level = body.level ?? existing.level;
          const department = body.department ?? existing.department;
          const status = body.status ?? existing.status;
          const permissions = body.permissions ? JSON.stringify(body.permissions) : existing.permissions;

          await env.DB.prepare(
            "UPDATE users SET uid = ?, name = ?, email = ?, role = ?, level = ?, department = ?, status = ?, permissions = ? WHERE id = ?"
          )
            .bind(uid, name, email, role, level, department, status, permissions, id)
            .run();

          await logAudit("Users", "USER_UPDATED", `Updated user ${name} (${uid}) -> Role: ${role}, Status: ${status}`);
          return json({ ok: true });
        }

        if (path.startsWith("/api/users/") && method === "DELETE") {
          const id = path.split("/").pop();
          const target = await env.DB.prepare("SELECT uid, name FROM users WHERE id = ?").bind(id).first();
          if (target && target.uid === "UT-001") {
            return json({ ok: false, error: "Cannot delete primary Master Admin (UT-001)" }, 400);
          }
          await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
          await logAudit("Users", "USER_DELETED", `Removed user ${target ? target.name : id}`);
          return json({ ok: true });
        }

        // 7. MASTER ADMIN CONFIGURATION ENDPOINT
        if (path === "/api/config" && method === "PUT") {
          const body = await request.json();
          const key = body.key;
          const val = JSON.stringify(body.value);

          await env.DB.prepare(
            "INSERT INTO app_config (config_key, config_value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(config_key) DO UPDATE SET config_value = excluded.config_value, updated_at = CURRENT_TIMESTAMP"
          )
            .bind(key, val)
            .run();

          await logAudit("Master Admin", "CONFIG_UPDATED", `Updated system configuration key: "${key}"`);
          return json({ ok: true });
        }

        return json({ ok: false, error: "API route not found" }, 404);
      }

      // Serve static assets from ./public
      if (env.ASSETS) {
        return await env.ASSETS.fetch(request);
      }
      return new Response("UniversalTask Worker Active", { status: 200 });
    } catch (err) {
      return json({ ok: false, error: err.message || "Internal Server Error" }, 500);
    }
  },
};
