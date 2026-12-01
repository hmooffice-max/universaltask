const STATE = {
  activeTab: "dashboard",
  adminSubTab: "modules",
  currentUser: null,
  users: [],
  attendance: [],
  tasks: [],
  todos: [],
  auditLogs: [],
  config: {
    modules: [],
    custom_fields: [],
    hierarchy_levels: [],
    roles: [],
    widgets: {},
    rules: {}
  },
  notifications: [],
  charts: {},
  filters: {
    taskSearch: "",
    taskPriority: "ALL",
    attSearch: "",
    auditSearch: ""
  }
};

// Escape HTML to prevent XSS & broken markup
function esc(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function todayStr() {
  return new Date().toISOString().split("T")[0];
}

function nowTimeStr() {
  return new Date().toTimeString().slice(0, 8);
}

// Toast Notification
function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  const el = document.createElement("div");
  const colors = {
    success: "border-emerald-400/50 bg-[#0B182E]/95 text-emerald-200",
    error: "border-rose-500/50 bg-[#1E0B18]/95 text-rose-200",
    gold: "border-[#D4AF37]/60 bg-[#0D1630]/95 text-[#F3E5AB]"
  };
  const icons = {
    success: "fa-circle-check text-emerald-400",
    error: "fa-circle-exclamation text-rose-400",
    gold: "fa-crown text-[#D4AF37]"
  };
  el.className = `pointer-events-auto glass-panel border ${colors[type] || colors.gold} px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-sm animate-scale-in`;
  el.innerHTML = `<i class="fa-solid ${icons[type] || icons.gold}"></i><span class="flex-1">${esc(message)}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateX(20px)";
    el.style.transition = "all 0.3s ease";
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

// API Wrapper
async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };
  if (STATE.currentUser) {
    headers["X-Actor-UID"] = STATE.currentUser.uid;
    headers["X-Actor-Name"] = encodeURIComponent(STATE.currentUser.name);
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

// Live Clock
setInterval(() => {
  const el = document.getElementById("header-clock");
  if (el) el.textContent = nowTimeStr();
  const bioClock = document.getElementById("biometric-clock");
  if (bioClock) bioClock.textContent = nowTimeStr();
}, 1000);

// Initialize App
async function loadBootstrapData(manual = false) {
  const syncIcon = document.getElementById("sync-icon");
  if (syncIcon) syncIcon.classList.add("fa-spin");
  try {
    const data = await api("/api/bootstrap");
    STATE.users = data.users || [];
    STATE.attendance = data.attendance || [];
    STATE.tasks = data.tasks || [];
    STATE.todos = data.todos || [];
    STATE.auditLogs = data.audit_logs || [];
    STATE.config = {
      modules: data.config.modules || [],
      custom_fields: data.config.custom_fields || [],
      hierarchy_levels: data.config.hierarchy_levels || [],
      roles: data.config.roles || [],
      widgets: data.config.widgets || {},
      rules: data.config.rules || {}
    };

    // Restore or select active user
    const savedUid = localStorage.getItem("ut_active_uid");
    STATE.currentUser =
      STATE.users.find((u) => u.uid === savedUid && u.status === "Active") ||
      STATE.users.find((u) => u.status === "Active") ||
      STATE.users[0];

    if (STATE.currentUser) {
      localStorage.setItem("ut_active_uid", STATE.currentUser.uid);
    }

    buildNotifications();
    renderUserHeader();
    renderSidebar();
    renderActiveView();
    if (manual) showToast("Synced with Cloudflare D1 (universaltask-db)", "gold");
  } catch (err) {
    showToast("Sync Error: " + err.message, "error");
  } finally {
    if (syncIcon) syncIcon.classList.remove("fa-spin");
  }
}

function buildNotifications() {
  const list = [];
  const pendingLeaves = STATE.attendance.filter((a) => a.status === "Pending");
  pendingLeaves.forEach((a) => {
    list.push({
      title: `${a.type} Approval Pending`,
      desc: `${a.user_name} requested ${a.type} for ${a.date}`,
      time: a.date,
      icon: "fa-clock text-amber-400"
    });
  });

  const pendingTasks = STATE.tasks.filter((t) => t.approval_status === "Pending" && t.status === "Completed");
  pendingTasks.forEach((t) => {
    list.push({
      title: "Task Sign-Off Needed",
      desc: `"${t.title}" completed by ${t.assigned_to}`,
      time: t.due_date || "Today",
      icon: "fa-list-check text-[#D4AF37]"
    });
  });

  const openTodos = STATE.todos.filter((td) => !td.completed && td.reminder_time);
  openTodos.forEach((td) => {
    list.push({
      title: `Reminder (${td.reminder_time})`,
      desc: td.title,
      time: td.due_date || "Today",
      icon: "fa-bell text-sky-400"
    });
  });

  STATE.notifications = list;
  document.getElementById("notif-badge").textContent = list.length;
  const notifContainer = document.getElementById("notif-list");
  if (!list.length) {
    notifContainer.innerHTML = `<p class="text-xs text-slate-400 py-4 text-center">All caught up! Zero pending alerts.</p>`;
  } else {
    notifContainer.innerHTML = list
      .map(
        (n) => `
      <div class="pt-2 flex items-start gap-3">
        <div class="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center shrink-0 mt-0.5">
          <i class="fa-solid ${n.icon} text-xs"></i>
        </div>
        <div class="min-w-0 flex-1">
          <p class="text-xs font-semibold text-white">${esc(n.title)}</p>
          <p class="text-[11px] text-slate-400 truncate">${esc(n.desc)}</p>
        </div>
      </div>`
      )
      .join("");
  }
}

function toggleNotifications() {
  document.getElementById("notif-dropdown").classList.toggle("hidden");
}

function markNotificationsRead() {
  STATE.notifications = [];
  document.getElementById("notif-badge").textContent = "0";
  document.getElementById("notif-list").innerHTML = `<p class="text-xs text-slate-400 py-4 text-center">Notifications cleared.</p>`;
}

function toggleSidebar() {
  const sb = document.getElementById("sidebar");
  const bd = document.getElementById("sidebar-backdrop");
  sb.classList.toggle("-translate-x-full");
  bd.classList.toggle("hidden");
}

function renderUserHeader() {
  const u = STATE.currentUser;
  if (!u) return;
  const initials = u.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  document.getElementById("user-avatar").textContent = initials;
  document.getElementById("current-user-name").textContent = u.name;
  document.getElementById("current-user-role").textContent = `${u.role} • ${u.uid}`;

  const switcher = document.getElementById("user-switcher");
  switcher.innerHTML = STATE.users
    .filter((usr) => usr.status === "Active")
    .map((usr) => `<option value="${esc(usr.uid)}" ${usr.uid === u.uid ? "selected" : ""}>${esc(usr.name)} (${esc(usr.role)})</option>`)
    .join("");
}

function switchActiveUser(uid) {
  const target = STATE.users.find((u) => u.uid === uid);
  if (!target) return;
  STATE.currentUser = target;
  localStorage.setItem("ut_active_uid", uid);
  renderUserHeader();
  renderSidebar();
  const allowed = getAllowedModules();
  if (!allowed.some((m) => m.id === STATE.activeTab)) {
    STATE.activeTab = allowed[0] ? allowed[0].id : "dashboard";
  }
  renderActiveView();
  showToast(`Switched active session to ${target.name} (${target.role})`, "gold");
}

function getAllowedModules() {
  const u = STATE.currentUser;
  const perms = u ? u.permissions || [] : [];
  return (STATE.config.modules || []).filter((m) => m.enabled && (u.role === "Master Admin" || perms.includes(m.id)));
}

function renderSidebar() {
  const nav = document.getElementById("sidebar-nav");
  const modules = getAllowedModules();
  nav.innerHTML = modules
    .map((m) => {
      const active = STATE.activeTab === m.id;
      return `
      <button onclick="selectTab('${esc(m.id)}')" class="w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition ${
        active ? "nav-item-active" : "text-slate-300 hover:bg-white/5 hover:text-white"
      }">
        <span class="flex items-center gap-3">
          <i class="fa-solid ${esc(m.icon)} w-5 text-center ${active ? "text-[#D4AF37]" : "text-slate-400"}"></i>
          <span>${esc(m.name)}</span>
        </span>
        ${m.id === "master_admin" ? '<span class="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F3E5AB] border border-[#D4AF37]/40">ADMIN</span>' : ""}
      </button>`;
    })
    .join("");
}

function selectTab(tabId) {
  STATE.activeTab = tabId;
  renderSidebar();
  renderActiveView();
  if (window.innerWidth < 1024) {
    const sb = document.getElementById("sidebar");
    if (!sb.classList.contains("-translate-x-full")) toggleSidebar();
  }
}

function openModal(title, html) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = html;
  const overlay = document.getElementById("modal-overlay");
  overlay.classList.remove("hidden");
  overlay.classList.add("flex");
}

function closeModal() {
  const overlay = document.getElementById("modal-overlay");
  overlay.classList.add("hidden");
  overlay.classList.remove("flex");
}

function canApprove() {
  if (!STATE.currentUser) return false;
  if (["Master Admin", "Manager", "Team Lead"].includes(STATE.currentUser.role)) return true;
  const lvl = (STATE.config.hierarchy_levels || []).find((l) => l.name === STATE.currentUser.level);
  return lvl ? Boolean(lvl.canApprove) : false;
}

// ==========================================
// VIEW ROUTER
// ==========================================
function renderActiveView() {
  const mod = (STATE.config.modules || []).find((m) => m.id === STATE.activeTab);
  document.getElementById("page-title").textContent = mod ? mod.name : "Command Center";

  const subtitles = {
    dashboard: "Executive KPIs, Live Analytics, Calendar & Real-Time Activity Stream",
    attendance: "Biometric Punch In/Out, Break Timer, Leave & Weekoff Approvals",
    tasks: "Enterprise Task Assignment, Weightage Scoring & Multi-Level Sign-Off",
    todos: "Personal Daily Checklists, Due Dates & Smart Reminders",
    users: "Employee Directory, Custom UIDs, Hierarchy Levels & Granular Permissions",
    audit: "Immutable Login History, Configuration Edits & Security Audit Trail",
    master_admin: "Total System Control: Modules, Custom Fields, Hierarchy, Rules & Widgets"
  };
  document.getElementById("page-subtitle").textContent = subtitles[STATE.activeTab] || "Custom Enterprise Module";

  const vp = document.getElementById("app-viewport");
  if (STATE.activeTab === "dashboard") renderDashboard(vp);
  else if (STATE.activeTab === "attendance") renderAttendance(vp);
  else if (STATE.activeTab === "tasks") renderTasks(vp);
  else if (STATE.activeTab === "todos") renderTodos(vp);
  else if (STATE.activeTab === "users") renderUsers(vp);
  else if (STATE.activeTab === "audit") renderAudit(vp);
  else if (STATE.activeTab === "master_admin") renderMasterAdmin(vp);
  else renderCustomModule(vp, mod);
}

// ==========================================
// 00. COMMAND CENTER DASHBOARD
// ==========================================
function renderDashboard(vp) {
  const w = STATE.config.widgets || {};
  const today = todayStr();
  const presentToday = STATE.attendance.filter((a) => a.date === today && a.type === "Present").length;
  const activeUsers = STATE.users.filter((u) => u.status === "Active").length;
  const completedTasks = STATE.tasks.filter((t) => t.status === "Completed").length;
  const pendingApprovals =
    STATE.attendance.filter((a) => a.status === "Pending").length +
    STATE.tasks.filter((t) => t.approval_status === "Pending").length;
  const openTodos = STATE.todos.filter((t) => !t.completed).length;

  vp.innerHTML = `
    <!-- KPI CARDS -->
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      ${
        w.kpiAttendance !== false
          ? `<div class="glass-card rounded-3xl p-6">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Today's Presence</span>
                <div class="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 flex items-center justify-center"><i class="fa-solid fa-user-check"></i></div>
              </div>
              <p class="text-3xl font-bold text-white mt-3">${presentToday} <span class="text-sm font-normal text-slate-400">/ ${activeUsers} Staff</span></p>
              <p class="text-xs text-emerald-400 mt-2"><i class="fa-solid fa-arrow-trend-up mr-1"></i>Live Biometric Sync</p>
            </div>`
          : ""
      }
      ${
        w.kpiTasks !== false
          ? `<div class="glass-card rounded-3xl p-6">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Task Velocity</span>
                <div class="w-10 h-10 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] flex items-center justify-center"><i class="fa-solid fa-list-check"></i></div>
              </div>
              <p class="text-3xl font-bold text-white mt-3">${completedTasks} <span class="text-sm font-normal text-slate-400">/ ${STATE.tasks.length} Done</span></p>
              <p class="text-xs text-[#F3E5AB] mt-2">${STATE.tasks.length ? Math.round((completedTasks / STATE.tasks.length) * 100) : 0}% Overall Completion</p>
            </div>`
          : ""
      }
      ${
        w.kpiApproval !== false
          ? `<div class="glass-card rounded-3xl p-6">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Pending Approvals</span>
                <div class="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-400 flex items-center justify-center"><i class="fa-solid fa-stamp"></i></div>
              </div>
              <p class="text-3xl font-bold text-white mt-3">${pendingApprovals}</p>
              <p class="text-xs text-amber-300 mt-2">Leaves, Weekoffs &amp; Task Sign-offs</p>
            </div>`
          : ""
      }
      ${
        w.kpiTodos !== false
          ? `<div class="glass-card rounded-3xl p-6">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Personal Checklist</span>
                <div class="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-400/30 text-sky-400 flex items-center justify-center"><i class="fa-solid fa-check-double"></i></div>
              </div>
              <p class="text-3xl font-bold text-white mt-3">${openTodos} <span class="text-sm font-normal text-slate-400">Open</span></p>
              <p class="text-xs text-sky-300 mt-2">Active Reminders Scheduled</p>
            </div>`
          : ""
      }
    </div>

    <!-- CHARTS ROW -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      ${
        w.chartAttendance !== false
          ? `<div class="glass-card rounded-3xl p-6 lg:col-span-2">
              <div class="flex items-center justify-between mb-4">
                <div>
                  <h3 class="text-base font-bold text-white">Workforce Attendance &amp; Productivity Trend</h3>
                  <p class="text-xs text-slate-400">Weekly attendance vs task weightage delivery</p>
                </div>
                <span class="text-xs px-3 py-1 rounded-full bg-[#D4AF37]/15 text-[#F3E5AB] border border-[#D4AF37]/30">Live Analytics</span>
              </div>
              <div class="h-64"><canvas id="attendanceChart"></canvas></div>
            </div>`
          : ""
      }
      ${
        w.chartTasks !== false
          ? `<div class="glass-card rounded-3xl p-6">
              <h3 class="text-base font-bold text-white mb-1">Task Status Breakdown</h3>
              <p class="text-xs text-slate-400 mb-4">Distribution across workflow stages</p>
              <div class="h-64 flex items-center justify-center"><canvas id="taskDoughnutChart"></canvas></div>
            </div>`
          : ""
      }
    </div>

    <!-- CALENDAR & ACTIVITY FEED -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      ${
        w.calendarWidget !== false
          ? `<div class="glass-card rounded-3xl p-6">
              <div class="flex items-center justify-between mb-4">
                <h3 class="text-base font-bold text-white"><i class="fa-regular fa-calendar text-[#D4AF37] mr-2"></i>Executive Calendar</h3>
                <span class="text-xs text-[#F3E5AB] font-semibold">${new Date().toLocaleString("en-US", { month: "long", year: "numeric" })}</span>
              </div>
              ${buildMiniCalendar()}
            </div>`
          : ""
      }
      ${
        w.activityFeed !== false
          ? `<div class="glass-card rounded-3xl p-6 lg:col-span-2">
              <div class="flex items-center justify-between mb-4">
                <h3 class="text-base font-bold text-white"><i class="fa-solid fa-bolt text-[#D4AF37] mr-2"></i>Live Enterprise Activity Feed</h3>
                <button onclick="selectTab('audit')" class="text-xs text-[#D4AF37] hover:underline">Full Audit Trail &rarr;</button>
              </div>
              <div class="space-y-3 max-h-72 overflow-y-auto custom-scrollbar pr-1">
                ${STATE.auditLogs
                  .slice(0, 8)
                  .map(
                    (log) => `
                  <div class="flex items-start justify-between gap-3 p-3 rounded-2xl bg-white/[0.03] border border-white/5">
                    <div class="flex items-start gap-3">
                      <span class="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-[#D4AF37]/15 text-[#F3E5AB] border border-[#D4AF37]/30 shrink-0">${esc(log.module)}</span>
                      <div>
                        <p class="text-xs font-medium text-slate-200">${esc(log.details)}</p>
                        <p class="text-[11px] text-slate-400 mt-0.5">By <span class="text-[#E5C158]">${esc(log.actor_name)}</span> • ${esc(log.action)}</p>
                      </div>
                    </div>
                    <span class="text-[10px] font-mono text-slate-500 shrink-0">${esc((log.created_at || "").slice(11, 16) || "Now")}</span>
                  </div>`
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }
    </div>
  `;

  initDashboardCharts();
}

function buildMiniCalendar() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = now.getDate();

  const headers = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]
    .map((d) => `<div class="text-center text-[11px] font-bold text-[#D4AF37] py-1">${d}</div>`)
    .join("");

  let cells = "";
  for (let i = 0; i < firstDay; i++) cells += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const isToday = d === today;
    const dateIso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const hasTask = STATE.tasks.some((t) => t.due_date === dateIso);
    cells += `
      <div class="aspect-square flex flex-col items-center justify-center rounded-xl text-xs font-medium relative ${
        isToday ? "gold-gradient text-[#060B19] font-bold shadow-md" : "text-slate-300 hover:bg-white/5"
      }">
        ${d}
        ${hasTask && !isToday ? '<span class="w-1 h-1 rounded-full bg-[#D4AF37] absolute bottom-1"></span>' : ""}
      </div>`;
  }

  return `<div class="grid grid-cols-7 gap-1">${headers}${cells}</div>`;
}

function initDashboardCharts() {
  Object.values(STATE.charts).forEach((c) => c && c.destroy());
  STATE.charts = {};

  const ctx1 = document.getElementById("attendanceChart");
  if (ctx1) {
    STATE.charts.att = new Chart(ctx1, {
      type: "line",
      data: {
        labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
        datasets: [
          {
            label: "Attendance %",
            data: [94, 96, 92, 98, 95, 88],
            borderColor: "#D4AF37",
            backgroundColor: "rgba(212, 175, 55, 0.16)",
            fill: true,
            tension: 0.4
          },
          {
            label: "Task Score %",
            data: [82, 88, 85, 91, 94, 90],
            borderColor: "#38BDF8",
            backgroundColor: "rgba(56, 189, 248, 0.08)",
            fill: true,
            tension: 0.4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: "#CBD5E1" } } },
        scales: {
          x: { ticks: { color: "#94A3B8" }, grid: { color: "rgba(255,255,255,0.05)" } },
          y: { ticks: { color: "#94A3B8" }, grid: { color: "rgba(255,255,255,0.05)" }, min: 50, max: 100 }
        }
      }
    });
  }

  const ctx2 = document.getElementById("taskDoughnutChart");
  if (ctx2) {
    const done = STATE.tasks.filter((t) => t.status === "Completed").length;
    const prog = STATE.tasks.filter((t) => t.status === "In Progress").length;
    const pend = STATE.tasks.filter((t) => t.status === "Pending").length;
    STATE.charts.tsk = new Chart(ctx2, {
      type: "doughnut",
      data: {
        labels: ["Completed", "In Progress", "Pending"],
        datasets: [
          {
            data: [done || 1, prog || 1, pend || 0],
            backgroundColor: ["#10B981", "#D4AF37", "#64748B"],
            borderWidth: 0
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "70%",
        plugins: { legend: { position: "bottom", labels: { color: "#CBD5E1" } } }
      }
    });
  }
}

// ==========================================
// 01. ATTENDANCE MANAGEMENT
// ==========================================
function renderAttendance(vp) {
  const u = STATE.currentUser;
  const today = todayStr();
  const todayRec = STATE.attendance.find((a) => a.uid === u.uid && a.date === today && a.type === "Present");
  const isPunchedIn = todayRec && !todayRec.punch_out;
  const onBreak = todayRec && Boolean(todayRec.break_start);

  const pendingApprovals = STATE.attendance.filter((a) => a.status === "Pending");
  const filtered = STATE.attendance.filter(
    (a) =>
      a.user_name.toLowerCase().includes(STATE.filters.attSearch.toLowerCase()) ||
      a.uid.toLowerCase().includes(STATE.filters.attSearch.toLowerCase()) ||
      a.type.toLowerCase().includes(STATE.filters.attSearch.toLowerCase())
  );

  vp.innerHTML = `
    <!-- Biometric Terminal & Actions -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="glass-card rounded-3xl p-6 lg:col-span-2 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div>
          <span class="text-xs uppercase tracking-widest text-[#D4AF37] font-semibold">Biometric Terminal • ${esc(u.uid)}</span>
          <div id="biometric-clock" class="text-4xl sm:text-5xl font-mono font-bold text-white mt-2">${nowTimeStr()}</div>
          <p class="text-xs text-slate-400 mt-2">
            Status:
            ${
              onBreak
                ? '<span class="text-amber-400 font-semibold">On Break (Since ' + esc(todayRec.break_start) + ')</span>'
                : isPunchedIn
                ? '<span class="text-emerald-400 font-semibold">Active Shift (In: ' + esc(todayRec.punch_in) + ')</span>'
                : todayRec
                ? '<span class="text-sky-400 font-semibold">Shift Completed (' + esc(todayRec.punch_in) + ' - ' + esc(todayRec.punch_out) + ')</span>'
                : '<span class="text-slate-300">Not Punched In Yet</span>'
            }
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          ${
            !todayRec
              ? `<button onclick="handlePunchIn()" class="btn-gold px-6 py-3.5 rounded-2xl text-sm flex items-center gap-2"><i class="fa-solid fa-fingerprint"></i> Punch In</button>`
              : isPunchedIn
              ? `
                <button onclick="handleBreakToggle(${todayRec.id})" class="px-5 py-3.5 rounded-2xl text-sm font-semibold border ${
                  onBreak ? "bg-amber-500 text-slate-950 border-amber-400" : "bg-amber-500/15 text-amber-300 border-amber-400/40"
                } transition">
                  <i class="fa-solid fa-mug-hot mr-1.5"></i>${onBreak ? "End Break" : "Start Break"}
                </button>
                <button onclick="handlePunchOut(${todayRec.id})" class="px-6 py-3.5 rounded-2xl text-sm font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-lg transition">
                  <i class="fa-solid fa-right-from-bracket mr-1.5"></i>Punch Out
                </button>`
              : `<span class="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-semibold"><i class="fa-solid fa-check-double mr-1.5"></i>Today's Attendance Logged</span>`
          }
        </div>
      </div>

      <div class="glass-card rounded-3xl p-6 flex flex-col justify-between">
        <div>
          <h3 class="text-base font-bold text-white">Leave &amp; Weekoff Request</h3>
          <p class="text-xs text-slate-400 mt-1">Apply for Paid Leave, Sick Leave, or Scheduled Weekoff</p>
        </div>
        <div class="flex gap-3 mt-5">
          <button onclick="openLeaveModal()" class="btn-gold flex-1 py-3 rounded-xl text-xs"><i class="fa-solid fa-calendar-plus mr-1.5"></i>Apply Leave / Weekoff</button>
          <button onclick="exportAttendanceCSV()" class="px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200"><i class="fa-solid fa-file-csv mr-1"></i>Report</button>
        </div>
      </div>
    </div>

    <!-- Approval Queue (If Manager / Master Admin) -->
    ${
      canApprove() && pendingApprovals.length
        ? `<div class="glass-card rounded-3xl p-6 border border-amber-400/40">
            <h3 class="text-base font-bold text-amber-300 mb-4"><i class="fa-solid fa-stamp mr-2"></i>Pending Leave &amp; Weekoff Approvals (${pendingApprovals.length})</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              ${pendingApprovals
                .map(
                  (a) => `
                <div class="p-4 rounded-2xl bg-[#060B19]/70 border border-white/10 flex flex-col justify-between gap-3">
                  <div>
                    <div class="flex items-center justify-between">
                      <span class="text-sm font-bold text-white">${esc(a.user_name)}</span>
                      <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300">${esc(a.type)}</span>
                    </div>
                    <p class="text-xs text-[#D4AF37] mt-1">Date: ${esc(a.date)}</p>
                    <p class="text-xs text-slate-400 mt-1">${esc(a.notes || "No remarks provided")}</p>
                  </div>
                  <div class="flex gap-2 pt-2 border-t border-white/10">
                    <button onclick="approveAttendance(${a.id}, 'Approved')" class="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white">Approve</button>
                    <button onclick="approveAttendance(${a.id}, 'Rejected')" class="flex-1 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-xs font-bold text-white">Reject</button>
                  </div>
                </div>`
                )
                .join("")}
            </div>
          </div>`
        : ""
    }

    <!-- Attendance Register Table -->
    <div class="glass-card rounded-3xl p-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <h3 class="text-base font-bold text-white">Attendance, Break &amp; Leave Logs</h3>
        <input type="text" value="${esc(STATE.filters.attSearch)}" oninput="STATE.filters.attSearch=this.value; renderAttendance(document.getElementById('app-viewport'))" placeholder="Search employee, UID or type..." class="input-navy sm:w-72" />
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-white/10 text-[11px] uppercase tracking-wider text-[#D4AF37]">
              <th class="py-3 px-4">Employee</th>
              <th class="py-3 px-4">Date</th>
              <th class="py-3 px-4">Type</th>
              <th class="py-3 px-4">Punch In</th>
              <th class="py-3 px-4">Punch Out</th>
              <th class="py-3 px-4">Break</th>
              <th class="py-3 px-4">Approval</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-sm">
            ${filtered
              .map(
                (a) => `
              <tr class="hover:bg-white/[0.02]">
                <td class="py-3.5 px-4 font-medium text-white">${esc(a.user_name)} <span class="text-xs text-slate-400">(${esc(a.uid)})</span></td>
                <td class="py-3.5 px-4 text-slate-300 font-mono text-xs">${esc(a.date)}</td>
                <td class="py-3.5 px-4"><span class="px-2.5 py-1 rounded-lg text-xs font-semibold ${
                  a.type === "Present" ? "bg-emerald-500/15 text-emerald-300" : "bg-sky-500/15 text-sky-300"
                }">${esc(a.type)}</span></td>
                <td class="py-3.5 px-4 font-mono text-xs text-slate-300">${esc(a.punch_in || "—")}</td>
                <td class="py-3.5 px-4 font-mono text-xs text-slate-300">${esc(a.punch_out || "—")}</td>
                <td class="py-3.5 px-4 text-xs text-amber-300">${a.break_minutes || 0} mins</td>
                <td class="py-3.5 px-4"><span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  a.status === "Approved"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : a.status === "Rejected"
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-amber-500/20 text-amber-300"
                }">${esc(a.status)}</span></td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function handlePunchIn() {
  try {
    await api("/api/attendance", {
      method: "POST",
      body: JSON.stringify({
        uid: STATE.currentUser.uid,
        user_name: STATE.currentUser.name,
        date: todayStr(),
        type: "Present",
        punch_in: nowTimeStr()
      })
    });
    showToast("Punched In successfully!", "success");
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

async function handleBreakToggle(id) {
  const rec = STATE.attendance.find((a) => a.id === id);
  if (!rec) return;
  try {
    if (!rec.break_start) {
      await api(`/api/attendance/${id}`, {
        method: "PUT",
        body: JSON.stringify({ break_start: nowTimeStr(), action_label: "BREAK_STARTED" })
      });
      showToast("Break timer started", "gold");
    } else {
      const [h1, m1] = rec.break_start.split(":").map(Number);
      const [h2, m2] = nowTimeStr().split(":").map(Number);
      const diff = Math.max(1, h2 * 60 + m2 - (h1 * 60 + m1));
      await api(`/api/attendance/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          break_start: null,
          break_minutes: (rec.break_minutes || 0) + diff,
          action_label: "BREAK_ENDED"
        })
      });
      showToast(`Break ended (+${diff} mins recorded)`, "success");
    }
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

async function handlePunchOut(id) {
  try {
    await api(`/api/attendance/${id}`, {
      method: "PUT",
      body: JSON.stringify({ punch_out: nowTimeStr(), break_start: null, action_label: "PUNCH_OUT" })
    });
    showToast("Punched Out for today!", "success");
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

function openLeaveModal() {
  const attFields = (STATE.config.custom_fields || []).filter((f) => f.module === "attendance");
  openModal(
    "Apply Leave / Weekoff",
    `<form onsubmit="submitLeaveRequest(event)" class="space-y-4">
      <div>
        <label class="block text-xs text-slate-300 mb-1.5">Request Type</label>
        <select id="lv-type" class="input-navy">
          <option value="Leave">Paid / Casual Leave</option>
          <option value="Weekoff">Scheduled Weekoff</option>
          <option value="Sick Leave">Sick Leave</option>
        </select>
      </div>
      <div>
        <label class="block text-xs text-slate-300 mb-1.5">Date</label>
        <input type="date" id="lv-date" value="${todayStr()}" required class="input-navy" />
      </div>
      ${attFields
        .map(
          (f) => `
        <div>
          <label class="block text-xs text-slate-300 mb-1.5">${esc(f.label)}</label>
          ${
            f.type === "dropdown"
              ? `<select class="input-navy lv-custom" data-label="${esc(f.label)}">${f.options
                  .map((o) => `<option value="${esc(o)}">${esc(o)}</option>`)
                  .join("")}</select>`
              : `<input type="text" class="input-navy lv-custom" data-label="${esc(f.label)}" />`
          }
        </div>`
        )
        .join("")}
      <div>
        <label class="block text-xs text-slate-300 mb-1.5">Reason / Notes</label>
        <textarea id="lv-notes" rows="3" placeholder="Enter reason..." class="input-navy"></textarea>
      </div>
      <button type="submit" class="btn-gold w-full py-3 rounded-xl text-sm">Submit Request</button>
    </form>`
  );
}

async function submitLeaveRequest(e) {
  e.preventDefault();
  try {
    await api("/api/attendance", {
      method: "POST",
      body: JSON.stringify({
        uid: STATE.currentUser.uid,
        user_name: STATE.currentUser.name,
        date: document.getElementById("lv-date").value,
        type: document.getElementById("lv-type").value,
        notes: document.getElementById("lv-notes").value
      })
    });
    closeModal();
    showToast("Leave / Weekoff request submitted!", "success");
    await loadBootstrapData();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function approveAttendance(id, status) {
  try {
    await api(`/api/attendance/${id}`, {
      method: "PUT",
      body: JSON.stringify({ status, action_label: `ATTENDANCE_${status.toUpperCase()}` })
    });
    showToast(`Request marked as ${status}`, status === "Approved" ? "success" : "error");
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

function exportAttendanceCSV() {
  const rows = [["UID", "Name", "Date", "Type", "Punch In", "Punch Out", "Break Mins", "Status"]];
  STATE.attendance.forEach((a) =>
    rows.push([a.uid, a.user_name, a.date, a.type, a.punch_in || "", a.punch_out || "", a.break_minutes || 0, a.status])
  );
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `UniversalTask_Attendance_${todayStr()}.csv`;
  a.click();
  showToast("Attendance CSV exported", "gold");
}

// ==========================================
// 02. TASK MANAGEMENT
// ==========================================
function renderTasks(vp) {
  const filtered = STATE.tasks.filter((t) => {
    const matchText =
      t.title.toLowerCase().includes(STATE.filters.taskSearch.toLowerCase()) ||
      t.assigned_to.toLowerCase().includes(STATE.filters.taskSearch.toLowerCase());
    const matchPrio = STATE.filters.taskPriority === "ALL" || t.priority === STATE.filters.taskPriority;
    return matchText && matchPrio;
  });

  vp.innerHTML = `
    <div class="glass-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex flex-wrap items-center gap-3 flex-1">
        <input type="text" value="${esc(STATE.filters.taskSearch)}" oninput="STATE.filters.taskSearch=this.value; renderTasks(document.getElementById('app-viewport'))" placeholder="Search task or assignee..." class="input-navy md:w-72" />
        <select onchange="STATE.filters.taskPriority=this.value; renderTasks(document.getElementById('app-viewport'))" class="input-navy md:w-44">
          <option value="ALL">All Priorities</option>
          <option value="Critical" ${STATE.filters.taskPriority === "Critical" ? "selected" : ""}>Critical</option>
          <option value="High" ${STATE.filters.taskPriority === "High" ? "selected" : ""}>High</option>
          <option value="Medium" ${STATE.filters.taskPriority === "Medium" ? "selected" : ""}>Medium</option>
          <option value="Low" ${STATE.filters.taskPriority === "Low" ? "selected" : ""}>Low</option>
        </select>
      </div>
      <button onclick="openCreateTaskModal()" class="btn-gold px-5 py-3 rounded-xl text-sm shrink-0">
        <i class="fa-solid fa-plus mr-1.5"></i>Create &amp; Assign Task
      </button>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
      ${filtered
        .map((t) => {
          const prioBadge = {
            Critical: "bg-rose-500/20 text-rose-300 border-rose-500/40",
            High: "bg-amber-500/20 text-amber-300 border-amber-500/40",
            Medium: "bg-sky-500/20 text-sky-300 border-sky-500/40",
            Low: "bg-slate-500/20 text-slate-300 border-slate-500/40"
          }[t.priority] || "bg-slate-500/20 text-slate-300";

          const customEntries = Object.entries(t.custom_data || {});
          return `
          <div class="glass-card rounded-3xl p-6 flex flex-col justify-between gap-4">
            <div>
              <div class="flex items-center justify-between gap-2">
                <span class="px-2.5 py-1 rounded-lg text-[11px] font-bold border ${prioBadge}">${esc(t.priority)}</span>
                <div class="flex items-center gap-2">
                  <span class="text-xs font-mono text-[#D4AF37] bg-[#D4AF37]/10 px-2.5 py-1 rounded-lg border border-[#D4AF37]/30">${t.weightage}% Wt</span>
                  <span class="text-xs text-slate-400 bg-white/5 px-2.5 py-1 rounded-lg">${esc(t.frequency)}</span>
                </div>
              </div>

              <h4 class="text-base font-bold text-white mt-3">${esc(t.title)}</h4>
              <p class="text-xs text-slate-400 mt-1 line-clamp-2">${esc(t.description || "Standard operational deliverable.")}</p>

              ${
                customEntries.length
                  ? `<div class="mt-3 flex flex-wrap gap-1.5">
                      ${customEntries
                        .map(
                          ([k, v]) =>
                            `<span class="text-[11px] px-2.5 py-0.5 rounded-md bg-white/5 text-slate-300 border border-white/10"><strong class="text-[#E5C158]">${esc(k)}:</strong> ${esc(v)}</span>`
                        )
                        .join("")}
                    </div>`
                  : ""
              }

              <div class="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                <span><i class="fa-solid fa-user text-[#D4AF37] mr-1.5"></i>${esc(t.assigned_to)}</span>
                <span><i class="fa-regular fa-calendar text-slate-400 mr-1"></i>${esc(t.due_date || "No Due Date")}</span>
              </div>
            </div>

            <div class="space-y-2.5 pt-2">
              <div class="flex items-center justify-between gap-2">
                <select onchange="updateTaskStatus(${t.id}, this.value)" class="input-navy text-xs py-2">
                  <option value="Pending" ${t.status === "Pending" ? "selected" : ""}>Status: Pending</option>
                  <option value="In Progress" ${t.status === "In Progress" ? "selected" : ""}>Status: In Progress</option>
                  <option value="Completed" ${t.status === "Completed" ? "selected" : ""}>Status: Completed</option>
                </select>
                <span class="px-3 py-2 rounded-xl text-[11px] font-bold shrink-0 ${
                  t.approval_status === "Approved"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : t.approval_status === "Rejected"
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-amber-500/20 text-amber-300"
                }">${esc(t.approval_status)}</span>
              </div>

              ${
                canApprove()
                  ? `<div class="flex items-center gap-2">
                      <button onclick="approveTask(${t.id}, 'Approved')" class="flex-1 py-2 rounded-xl bg-emerald-600/80 hover:bg-emerald-500 text-xs font-bold text-white"><i class="fa-solid fa-check mr-1"></i>Approve</button>
                      <button onclick="approveTask(${t.id}, 'Rejected')" class="flex-1 py-2 rounded-xl bg-amber-600/80 hover:bg-amber-500 text-xs font-bold text-white"><i class="fa-solid fa-rotate-left mr-1"></i>Reject</button>
                      <button onclick="deleteTask(${t.id})" class="px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white text-xs"><i class="fa-solid fa-trash"></i></button>
                    </div>`
                  : ""
              }
            </div>
          </div>`;
        })
        .join("")}
    </div>
  `;
}

function openCreateTaskModal() {
  const taskFields = (STATE.config.custom_fields || []).filter((f) => f.module === "tasks");
  openModal(
    "Create & Assign New Task",
    `<form onsubmit="submitNewTask(event)" class="space-y-4">
      <div>
        <label class="block text-xs text-slate-300 mb-1">Task Title *</label>
        <input type="text" id="tk-title" required placeholder="e.g. Monthly Regional KPI Audit" class="input-navy" />
      </div>
      <div>
        <label class="block text-xs text-slate-300 mb-1">Description</label>
        <textarea id="tk-desc" rows="2" placeholder="Deliverable instructions..." class="input-navy"></textarea>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs text-slate-300 mb-1">Assign To *</label>
          <select id="tk-assignee" class="input-navy">
            ${STATE.users
              .filter((u) => u.status === "Active")
              .map((u) => `<option value="${esc(u.uid)}|${esc(u.name)}">${esc(u.name)} (${esc(u.role)})</option>`)
              .join("")}
          </select>
        </div>
        <div>
          <label class="block text-xs text-slate-300 mb-1">Frequency</label>
          <select id="tk-freq" class="input-navy">
            <option value="One-Time">One-Time</option>
            <option value="Daily">Daily</option>
            <option value="Weekly">Weekly</option>
            <option value="Monthly">Monthly</option>
          </select>
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label class="block text-xs text-slate-300 mb-1">Priority</label>
          <select id="tk-prio" class="input-navy">
            <option value="Critical">Critical</option>
            <option value="High" selected>High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
        <div>
          <label class="block text-xs text-slate-300 mb-1">Weightage (%)</label>
          <input type="number" id="tk-wt" min="1" max="100" value="25" required class="input-navy" />
        </div>
        <div>
          <label class="block text-xs text-slate-300 mb-1">Due Date</label>
          <input type="date" id="tk-due" value="${todayStr()}" class="input-navy" />
        </div>
      </div>

      ${
        taskFields.length
          ? `<div class="pt-3 border-t border-white/10 space-y-3">
              <p class="text-xs font-bold text-[#D4AF37]">Custom Fields (Master Admin Configured)</p>
              ${taskFields
                .map(
                  (f) => `
                <div>
                  <label class="block text-xs text-slate-300 mb-1">${esc(f.label)} ${f.required ? "*" : ""}</label>
                  ${
                    f.type === "dropdown"
                      ? `<select class="input-navy tk-custom" data-label="${esc(f.label)}">${f.options
                          .map((o) => `<option value="${esc(o)}">${esc(o)}</option>`)
                          .join("")}</select>`
                      : `<input type="${f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}" class="input-navy tk-custom" data-label="${esc(f.label)}" ${f.required ? "required" : ""} />`
                  }
                </div>`
                )
                .join("")}
            </div>`
          : ""
      }

      <button type="submit" class="btn-gold w-full py-3 rounded-xl text-sm">Assign Task</button>
    </form>`
  );
}

async function submitNewTask(e) {
  e.preventDefault();
  const [assignedUid, assignedTo] = document.getElementById("tk-assignee").value.split("|");
  const customData = {};
  document.querySelectorAll(".tk-custom").forEach((el) => {
    customData[el.dataset.label] = el.value;
  });

  try {
    await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("tk-title").value,
        description: document.getElementById("tk-desc").value,
        assigned_uid: assignedUid,
        assigned_to: assignedTo,
        created_by: STATE.currentUser.name,
        frequency: document.getElementById("tk-freq").value,
        priority: document.getElementById("tk-prio").value,
        weightage: Number(document.getElementById("tk-wt").value),
        due_date: document.getElementById("tk-due").value,
        custom_data: customData
      })
    });
    closeModal();
    showToast("Task assigned & saved to D1!", "success");
    await loadBootstrapData();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function updateTaskStatus(id, status) {
  try {
    await api(`/api/tasks/${id}`, { method: "PUT", body: JSON.stringify({ status }) });
    showToast(`Task status updated to ${status}`, "success");
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

async function approveTask(id, approval_status) {
  try {
    await api(`/api/tasks/${id}`, { method: "PUT", body: JSON.stringify({ approval_status }) });
    showToast(`Task ${approval_status}`, approval_status === "Approved" ? "success" : "error");
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

async function deleteTask(id) {
  try {
    await api(`/api/tasks/${id}`, { method: "DELETE" });
    showToast("Task deleted", "gold");
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

// ==========================================
// 03. TO-DO LIST & REMINDERS
// ==========================================
function renderTodos(vp) {
  const myTodos = STATE.todos.filter((t) => t.uid === STATE.currentUser.uid || STATE.currentUser.role === "Master Admin");
  const doneCount = myTodos.filter((t) => t.completed).length;
  const pct = myTodos.length ? Math.round((doneCount / myTodos.length) * 100) : 0;

  vp.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Add To-Do Form -->
      <div class="glass-card rounded-3xl p-6 h-fit">
        <h3 class="text-base font-bold text-white mb-1">Add Personal Task / Reminder</h3>
        <p class="text-xs text-slate-400 mb-4">Daily checklist with due dates &amp; timed reminders</p>
        <form onsubmit="submitTodo(event)" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-300 mb-1">Checklist Item *</label>
            <input type="text" id="td-title" required placeholder="e.g. Send daily summary at 6 PM" class="input-navy" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-300 mb-1">Priority</label>
              <select id="td-prio" class="input-navy">
                <option value="High">High</option>
                <option value="Medium" selected>Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-300 mb-1">Due Date</label>
              <input type="date" id="td-due" value="${todayStr()}" class="input-navy" />
            </div>
          </div>
          <div>
            <label class="block text-xs text-slate-300 mb-1">Reminder Time</label>
            <input type="time" id="td-time" value="17:00" class="input-navy" />
          </div>
          <button type="submit" class="btn-gold w-full py-3 rounded-xl text-sm"><i class="fa-solid fa-plus mr-1.5"></i>Add to Checklist</button>
        </form>
      </div>

      <!-- Daily Checklist -->
      <div class="glass-card rounded-3xl p-6 lg:col-span-2">
        <div class="flex items-center justify-between mb-3">
          <div>
            <h3 class="text-base font-bold text-white">Daily Checklist (${doneCount}/${myTodos.length})</h3>
            <p class="text-xs text-slate-400">Personal productivity tracker</p>
          </div>
          <span class="text-sm font-bold text-[#D4AF37]">${pct}% Done</span>
        </div>
        <div class="w-full h-2.5 bg-white/10 rounded-full overflow-hidden mb-6">
          <div class="h-full gold-gradient transition-all duration-500" style="width:${pct}%"></div>
        </div>

        <div class="space-y-3">
          ${
            myTodos.length
              ? myTodos
                  .map(
                    (td) => `
                  <div class="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#060B19]/65 border ${
                    td.completed ? "border-emerald-500/20 opacity-65" : "border-[#D4AF37]/25"
                  }">
                    <label class="flex items-center gap-3.5 cursor-pointer flex-1 min-w-0">
                      <input type="checkbox" ${td.completed ? "checked" : ""} onchange="toggleTodo(${td.id}, this.checked)" class="w-5 h-5 accent-[#D4AF37] rounded cursor-pointer" />
                      <div class="min-w-0 flex-1">
                        <p class="text-sm font-medium ${td.completed ? "line-through text-slate-400" : "text-white"} truncate">${esc(td.title)}</p>
                        <div class="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 mt-1">
                          <span class="text-[#E5C158]">${esc(td.priority)}</span>
                          <span><i class="fa-regular fa-calendar mr-1"></i>${esc(td.due_date || "Today")}</span>
                          ${td.reminder_time ? `<span><i class="fa-regular fa-bell text-sky-400 mr-1"></i>${esc(td.reminder_time)}</span>` : ""}
                        </div>
                      </div>
                    </label>
                    <button onclick="deleteTodo(${td.id})" class="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-white/5"><i class="fa-solid fa-trash-can"></i></button>
                  </div>`
                  )
                  .join("")
              : `<p class="text-center text-sm text-slate-400 py-10">No checklist items yet. Add one on the left!</p>`
          }
        </div>
      </div>
    </div>
  `;
}

async function submitTodo(e) {
  e.preventDefault();
  try {
    await api("/api/todos", {
      method: "POST",
      body: JSON.stringify({
        uid: STATE.currentUser.uid,
        title: document.getElementById("td-title").value,
        priority: document.getElementById("td-prio").value,
        due_date: document.getElementById("td-due").value,
        reminder_time: document.getElementById("td-time").value
      })
    });
    showToast("Checklist item added!", "success");
    await loadBootstrapData();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function toggleTodo(id, completed) {
  try {
    await api(`/api/todos/${id}`, { method: "PUT", body: JSON.stringify({ completed }) });
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

async function deleteTodo(id) {
  try {
    await api(`/api/todos/${id}`, { method: "DELETE" });
    showToast("Item removed", "gold");
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

// ==========================================
// 04. USER MANAGEMENT
// ==========================================
function renderUsers(vp) {
  vp.innerHTML = `
    <div class="glass-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h3 class="text-base font-bold text-white">Enterprise User Directory &amp; Access Control</h3>
        <p class="text-xs text-slate-400">Manage UIDs, Custom Levels, Module Permissions &amp; Active/Inactive Status</p>
      </div>
      <button onclick="openUserModal()" class="btn-gold px-5 py-3 rounded-xl text-sm"><i class="fa-solid fa-user-plus mr-1.5"></i>Add New User</button>
    </div>

    <div class="glass-card rounded-3xl p-6 overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="border-b border-white/10 text-[11px] uppercase tracking-wider text-[#D4AF37]">
            <th class="py-3 px-4">UID</th>
            <th class="py-3 px-4">Name &amp; Email</th>
            <th class="py-3 px-4">Role &amp; Level</th>
            <th class="py-3 px-4">Permissions</th>
            <th class="py-3 px-4">Status</th>
            <th class="py-3 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/5 text-sm">
          ${STATE.users
            .map(
              (u) => `
            <tr class="hover:bg-white/[0.02]">
              <td class="py-3.5 px-4 font-mono text-xs text-[#F3E5AB] font-bold">${esc(u.uid)}</td>
              <td class="py-3.5 px-4">
                <p class="font-semibold text-white">${esc(u.name)}</p>
                <p class="text-xs text-slate-400">${esc(u.email)} • ${esc(u.department)}</p>
              </td>
              <td class="py-3.5 px-4">
                <span class="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D4AF37]/15 text-[#F3E5AB]">${esc(u.role)}</span>
                <p class="text-[11px] text-slate-400 mt-1">${esc(u.level)}</p>
              </td>
              <td class="py-3.5 px-4">
                <div class="flex flex-wrap gap-1 max-w-xs">
                  ${(u.permissions || [])
                    .map((p) => `<span class="text-[10px] px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10">${esc(p)}</span>`)
                    .join("")}
                </div>
              </td>
              <td class="py-3.5 px-4">
                <button onclick="toggleUserStatus(${u.id}, '${u.status === "Active" ? "Inactive" : "Active"}')" class="px-3 py-1 rounded-full text-xs font-bold ${
                  u.status === "Active" ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"
                }">${esc(u.status)}</button>
              </td>
              <td class="py-3.5 px-4 text-right space-x-2">
                <button onclick="openUserModal(${u.id})" class="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#D4AF37]"><i class="fa-solid fa-pen-to-square"></i></button>
                ${
                  u.uid !== "UT-001"
                    ? `<button onclick="deleteUser(${u.id})" class="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/25 text-rose-300"><i class="fa-solid fa-trash"></i></button>`
                    : ""
                }
              </td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function openUserModal(userId = null) {
  const existing = userId ? STATE.users.find((u) => u.id === userId) : null;
  const levels = STATE.config.hierarchy_levels || [];
  const roles = STATE.config.roles || [];
  const modules = STATE.config.modules || [];
  const activePerms = existing ? existing.permissions || [] : ["dashboard", "attendance", "tasks", "todos"];

  openModal(
    existing ? `Edit User (${existing.uid})` : "Create New Enterprise User",
    `<form onsubmit="submitUserForm(event, ${userId || "null"})" class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs text-slate-300 mb-1">Custom UID *</label>
          <input type="text" id="usr-uid" required value="${esc(existing ? existing.uid : "UT-00" + (STATE.users.length + 1))}" class="input-navy font-mono" />
        </div>
        <div>
          <label class="block text-xs text-slate-300 mb-1">Full Name *</label>
          <input type="text" id="usr-name" required value="${esc(existing ? existing.name : "")}" placeholder="e.g. Zoya Khan" class="input-navy" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs text-slate-300 mb-1">Email *</label>
          <input type="email" id="usr-email" required value="${esc(existing ? existing.email : "")}" placeholder="user@universaltask.app" class="input-navy" />
        </div>
        <div>
          <label class="block text-xs text-slate-300 mb-1">Department</label>
          <input type="text" id="usr-dept" value="${esc(existing ? existing.department : "Operations")}" class="input-navy" />
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label class="block text-xs text-slate-300 mb-1">Role</label>
          <select id="usr-role" class="input-navy">
            ${roles.map((r) => `<option value="${esc(r.name)}" ${existing && existing.role === r.name ? "selected" : ""}>${esc(r.name)}</option>`).join("")}
          </select>
        </div>
        <div>
          <label class="block text-xs text-slate-300 mb-1">Hierarchy Level</label>
          <select id="usr-level" class="input-navy">
            ${levels.map((l) => `<option value="${esc(l.name)}" ${existing && existing.level === l.name ? "selected" : ""}>${esc(l.name)}</option>`).join("")}
          </select>
        </div>
        <div>
          <label class="block text-xs text-slate-300 mb-1">Status</label>
          <select id="usr-status" class="input-navy">
            <option value="Active" ${!existing || existing.status === "Active" ? "selected" : ""}>Active</option>
            <option value="Inactive" ${existing && existing.status === "Inactive" ? "selected" : ""}>Inactive</option>
          </select>
        </div>
      </div>

      <div>
        <label class="block text-xs font-bold text-[#D4AF37] mb-2">Module Permissions</label>
        <div class="grid grid-cols-2 gap-2">
          ${modules
            .map(
              (m) => `
            <label class="flex items-center gap-2 p-2.5 rounded-xl bg-white/5 border border-white/10 text-xs cursor-pointer">
              <input type="checkbox" class="usr-perm accent-[#D4AF37]" value="${esc(m.id)}" ${activePerms.includes(m.id) ? "checked" : ""} />
              <span>${esc(m.name)}</span>
            </label>`
            )
            .join("")}
        </div>
      </div>

      <button type="submit" class="btn-gold w-full py-3 rounded-xl text-sm">${existing ? "Save User Changes" : "Create User"}</button>
    </form>`
  );
}

async function submitUserForm(e, userId) {
  e.preventDefault();
  const permissions = Array.from(document.querySelectorAll(".usr-perm:checked")).map((cb) => cb.value);
  const payload = {
    uid: document.getElementById("usr-uid").value.trim(),
    name: document.getElementById("usr-name").value.trim(),
    email: document.getElementById("usr-email").value.trim(),
    department: document.getElementById("usr-dept").value.trim(),
    role: document.getElementById("usr-role").value,
    level: document.getElementById("usr-level").value,
    status: document.getElementById("usr-status").value,
    permissions
  };

  try {
    if (userId) {
      await api(`/api/users/${userId}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("User updated!", "success");
    } else {
      await api("/api/users", { method: "POST", body: JSON.stringify(payload) });
      showToast("New user added!", "success");
    }
    closeModal();
    await loadBootstrapData();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function toggleUserStatus(id, status) {
  try {
    await api(`/api/users/${id}`, { method: "PUT", body: JSON.stringify({ status }) });
    showToast(`User marked ${status}`, "gold");
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

async function deleteUser(id) {
  try {
    await api(`/api/users/${id}`, { method: "DELETE" });
    showToast("User deleted", "gold");
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

// ==========================================
// 05. AUDIT MANAGEMENT
// ==========================================
function renderAudit(vp) {
  const filtered = STATE.auditLogs.filter(
    (l) =>
      l.actor_name.toLowerCase().includes(STATE.filters.auditSearch.toLowerCase()) ||
      l.module.toLowerCase().includes(STATE.filters.auditSearch.toLowerCase()) ||
      l.details.toLowerCase().includes(STATE.filters.auditSearch.toLowerCase())
  );

  vp.innerHTML = `
    <div class="glass-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h3 class="text-base font-bold text-white">Security &amp; Compliance Audit Ledger</h3>
        <p class="text-xs text-slate-400">Immutable record of Logins, Punches, Approvals, User Edits &amp; Master Admin Changes</p>
      </div>
      <input type="text" value="${esc(STATE.filters.auditSearch)}" oninput="STATE.filters.auditSearch=this.value; renderAudit(document.getElementById('app-viewport'))" placeholder="Filter audit trail..." class="input-navy sm:w-72" />
    </div>

    <div class="glass-card rounded-3xl p-6 overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="border-b border-white/10 text-[11px] uppercase tracking-wider text-[#D4AF37]">
            <th class="py-3 px-4">Timestamp</th>
            <th class="py-3 px-4">Actor</th>
            <th class="py-3 px-4">Module</th>
            <th class="py-3 px-4">Event</th>
            <th class="py-3 px-4">Details</th>
            <th class="py-3 px-4">Edge IP</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/5 text-xs">
          ${filtered
            .map(
              (l) => `
            <tr class="hover:bg-white/[0.02]">
              <td class="py-3.5 px-4 font-mono text-slate-400 whitespace-nowrap">${esc(l.created_at || "")}</td>
              <td class="py-3.5 px-4 font-semibold text-white">${esc(l.actor_name)} <span class="text-slate-400">(${esc(l.actor_uid)})</span></td>
              <td class="py-3.5 px-4"><span class="px-2.5 py-0.5 rounded bg-[#D4AF37]/15 text-[#F3E5AB] font-bold">${esc(l.module)}</span></td>
              <td class="py-3.5 px-4 font-mono text-sky-300">${esc(l.action)}</td>
              <td class="py-3.5 px-4 text-slate-300">${esc(l.details)}</td>
              <td class="py-3.5 px-4 font-mono text-slate-500">${esc(l.ip_address)}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

// ==========================================
// 06. MASTER ADMIN STUDIO (FULL CONTROL)
// ==========================================
function renderMasterAdmin(vp) {
  const tabs = [
    { id: "modules", label: "Modules (Add/Edit/Toggle)", icon: "fa-cubes" },
    { id: "fields", label: "Custom Fields & Dropdowns", icon: "fa-sliders" },
    { id: "hierarchy", label: "Unlimited Levels & Hierarchy", icon: "fa-sitemap" },
    { id: "widgets", label: "Dashboard Cards & Widgets", icon: "fa-table-cells-large" },
    { id: "rules", label: "Workflow & Notification Rules", icon: "fa-gears" }
  ];

  vp.innerHTML = `
    <div class="glass-card rounded-3xl p-4 flex flex-wrap gap-2">
      ${tabs
        .map(
          (t) => `
        <button onclick="STATE.adminSubTab='${t.id}'; renderMasterAdmin(document.getElementById('app-viewport'))" class="px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition ${
          STATE.adminSubTab === t.id ? "btn-gold" : "bg-white/5 text-slate-300 hover:bg-white/10"
        }">
          <i class="fa-solid ${t.icon}"></i>${t.label}
        </button>`
        )
        .join("")}
    </div>

    <div id="master-admin-body"></div>
  `;

  const body = document.getElementById("master-admin-body");
  if (STATE.adminSubTab === "modules") renderAdminModules(body);
  else if (STATE.adminSubTab === "fields") renderAdminFields(body);
  else if (STATE.adminSubTab === "hierarchy") renderAdminHierarchy(body);
  else if (STATE.adminSubTab === "widgets") renderAdminWidgets(body);
  else renderAdminRules(body);
}

function renderAdminModules(el) {
  const mods = STATE.config.modules || [];
  el.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="glass-card rounded-3xl p-6 h-fit">
        <h4 class="text-base font-bold text-white mb-1">Create Custom Module</h4>
        <p class="text-xs text-slate-400 mb-4">Dynamically add new modules to sidebar &amp; permissions</p>
        <form onsubmit="addCustomModule(event)" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-300 mb-1">Module Name *</label>
            <input type="text" id="mod-name" required placeholder="e.g. Expense & Claims" class="input-navy" />
          </div>
          <div>
            <label class="block text-xs text-slate-300 mb-1">FontAwesome Icon</label>
            <input type="text" id="mod-icon" value="fa-layer-group" class="input-navy font-mono" />
          </div>
          <button type="submit" class="btn-gold w-full py-3 rounded-xl text-sm">Add Module</button>
        </form>
      </div>

      <div class="glass-card rounded-3xl p-6 lg:col-span-2 space-y-3">
        <h4 class="text-base font-bold text-white mb-3">Active &amp; Disabled Modules</h4>
        ${mods
          .map(
            (m, idx) => `
          <div class="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#060B19]/70 border border-white/10">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center"><i class="fa-solid ${esc(m.icon)}"></i></div>
              <div>
                <p class="text-sm font-bold text-white">${esc(m.name)}</p>
                <p class="text-[11px] font-mono text-slate-400">ID: ${esc(m.id)}</p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button onclick="renameModule(${idx})" class="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-[#F3E5AB]">Rename</button>
              ${
                !m.core
                  ? `<button onclick="toggleModule(${idx})" class="px-3 py-1.5 rounded-xl text-xs font-bold ${
                      m.enabled ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-700 text-slate-300"
                    }">${m.enabled ? "Enabled" : "Disabled"}</button>
                    <button onclick="deleteModule(${idx})" class="p-2 rounded-xl bg-rose-500/15 text-rose-300 hover:bg-rose-500 hover:text-white"><i class="fa-solid fa-trash"></i></button>`
                  : `<span class="text-[11px] text-slate-500 px-2">Core System</span>`
              }
            </div>
          </div>`
          )
          .join("")}
      </div>
    </div>
  `;
}

async function addCustomModule(e) {
  e.preventDefault();
  const name = document.getElementById("mod-name").value.trim();
  const icon = document.getElementById("mod-icon").value.trim() || "fa-layer-group";
  const id = "mod_" + name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  const updated = [...(STATE.config.modules || []), { id, name, icon, enabled: true, core: false }];
  await saveConfig("modules", updated, `Module "${name}" added`);
}

async function toggleModule(idx) {
  const updated = [...STATE.config.modules];
  updated[idx].enabled = !updated[idx].enabled;
  await saveConfig("modules", updated, `Module "${updated[idx].name}" ${updated[idx].enabled ? "enabled" : "disabled"}`);
}

async function renameModule(idx) {
  const updated = [...STATE.config.modules];
  const next = prompt("Enter new module name:", updated[idx].name);
  if (!next || !next.trim()) return;
  updated[idx].name = next.trim();
  await saveConfig("modules", updated, `Module renamed to "${updated[idx].name}"`);
}

async function deleteModule(idx) {
  const updated = STATE.config.modules.filter((_, i) => i !== idx);
  await saveConfig("modules", updated, "Custom module deleted");
}

function renderAdminFields(el) {
  const fields = STATE.config.custom_fields || [];
  el.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="glass-card rounded-3xl p-6 h-fit">
        <h4 class="text-base font-bold text-white mb-1">Add Custom Field / Dropdown</h4>
        <p class="text-xs text-slate-400 mb-4">Inject custom inputs directly into Tasks or Attendance forms</p>
        <form onsubmit="addCustomField(event)" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-300 mb-1">Target Module</label>
            <select id="cf-mod" class="input-navy">
              <option value="tasks">Task Management</option>
              <option value="attendance">Attendance Management</option>
            </select>
          </div>
          <div>
            <label class="block text-xs text-slate-300 mb-1">Field Label *</label>
            <input type="text" id="cf-label" required placeholder="e.g. Branch / Circle" class="input-navy" />
          </div>
          <div>
            <label class="block text-xs text-slate-300 mb-1">Field Type</label>
            <select id="cf-type" class="input-navy">
              <option value="dropdown">Dropdown Select</option>
              <option value="text">Text Input</option>
              <option value="number">Number Input</option>
              <option value="date">Date Picker</option>
            </select>
          </div>
          <div>
            <label class="block text-xs text-slate-300 mb-1">Dropdown Options (comma separated)</label>
            <input type="text" id="cf-opts" placeholder="Option A, Option B, Option C" class="input-navy" />
          </div>
          <button type="submit" class="btn-gold w-full py-3 rounded-xl text-sm">Save Custom Field</button>
        </form>
      </div>

      <div class="glass-card rounded-3xl p-6 lg:col-span-2 space-y-3">
        <h4 class="text-base font-bold text-white mb-3">Configured Custom Fields (${fields.length})</h4>
        ${fields
          .map(
            (f, idx) => `
          <div class="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#060B19]/70 border border-white/10">
            <div>
              <div class="flex items-center gap-2">
                <span class="text-sm font-bold text-white">${esc(f.label)}</span>
                <span class="text-[10px] px-2 py-0.5 rounded bg-[#D4AF37]/20 text-[#F3E5AB] uppercase">${esc(f.module)}</span>
                <span class="text-[10px] px-2 py-0.5 rounded bg-white/10 text-slate-300">${esc(f.type)}</span>
              </div>
              ${f.options && f.options.length ? `<p class="text-xs text-slate-400 mt-1">Options: ${esc(f.options.join(", "))}</p>` : ""}
            </div>
            <button onclick="deleteCustomField(${idx})" class="p-2 rounded-xl bg-rose-500/15 text-rose-300 hover:bg-rose-500 hover:text-white"><i class="fa-solid fa-trash"></i></button>
          </div>`
          )
          .join("")}
      </div>
    </div>
  `;
}

async function addCustomField(e) {
  e.preventDefault();
  const optsRaw = document.getElementById("cf-opts").value;
  const options = optsRaw ? optsRaw.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const next = [
    ...(STATE.config.custom_fields || []),
    {
      id: "cf_" + Date.now(),
      module: document.getElementById("cf-mod").value,
      label: document.getElementById("cf-label").value.trim(),
      type: document.getElementById("cf-type").value,
      options,
      required: false
    }
  ];
  await saveConfig("custom_fields", next, "Custom form field added");
}

async function deleteCustomField(idx) {
  const next = STATE.config.custom_fields.filter((_, i) => i !== idx);
  await saveConfig("custom_fields", next, "Custom field removed");
}

function renderAdminHierarchy(el) {
  const levels = STATE.config.hierarchy_levels || [];
  el.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="glass-card rounded-3xl p-6 h-fit">
        <h4 class="text-base font-bold text-white mb-1">Add Custom Hierarchy Level</h4>
        <p class="text-xs text-slate-400 mb-4">Build unlimited reporting tiers (L1 to Ln)</p>
        <form onsubmit="addHierarchyLevel(event)" class="space-y-3.5">
          <div>
            <label class="block text-xs text-slate-300 mb-1">Level Name *</label>
            <input type="text" id="lvl-name" required placeholder="e.g. L5 - Field Associate" class="input-navy" />
          </div>
          <div>
            <label class="block text-xs text-slate-300 mb-1">Reports To (Parent Level)</label>
            <select id="lvl-parent" class="input-navy">
              <option value="None">None (Top Level)</option>
              ${levels.map((l) => `<option value="${esc(l.name)}">${esc(l.name)}</option>`).join("")}
            </select>
          </div>
          <label class="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input type="checkbox" id="lvl-approve" class="accent-[#D4AF37]" />
            <span>Grant Approval Authority (Leaves &amp; Tasks)</span>
          </label>
          <button type="submit" class="btn-gold w-full py-3 rounded-xl text-sm">Add Hierarchy Level</button>
        </form>
      </div>

      <div class="glass-card rounded-3xl p-6 lg:col-span-2 space-y-3">
        <h4 class="text-base font-bold text-white mb-3">Organizational Hierarchy Structure (${levels.length} Levels)</h4>
        ${levels
          .map(
            (l, idx) => `
          <div class="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#060B19]/70 border border-white/10">
            <div>
              <p class="text-sm font-bold text-[#F3E5AB]">${esc(l.name)}</p>
              <p class="text-xs text-slate-400 mt-0.5">Reports To: <span class="text-white">${esc(l.parent)}</span> • Approval Authority: <span class="${
              l.canApprove ? "text-emerald-400" : "text-slate-400"
            }">${l.canApprove ? "Yes" : "No"}</span></p>
            </div>
            <button onclick="deleteHierarchyLevel(${idx})" class="p-2 rounded-xl bg-rose-500/15 text-rose-300 hover:bg-rose-500 hover:text-white"><i class="fa-solid fa-trash"></i></button>
          </div>`
          )
          .join("")}
      </div>
    </div>
  `;
}

async function addHierarchyLevel(e) {
  e.preventDefault();
  const next = [
    ...(STATE.config.hierarchy_levels || []),
    {
      id: "lvl_" + Date.now(),
      rank: (STATE.config.hierarchy_levels || []).length + 1,
      name: document.getElementById("lvl-name").value.trim(),
      parent: document.getElementById("lvl-parent").value,
      canApprove: document.getElementById("lvl-approve").checked
    }
  ];
  await saveConfig("hierarchy_levels", next, "Hierarchy level added");
}

async function deleteHierarchyLevel(idx) {
  const next = STATE.config.hierarchy_levels.filter((_, i) => i !== idx);
  await saveConfig("hierarchy_levels", next, "Hierarchy level removed");
}

function renderAdminWidgets(el) {
  const w = STATE.config.widgets || {};
  const items = [
    { key: "kpiAttendance", label: "KPI Card: Today's Presence" },
    { key: "kpiTasks", label: "KPI Card: Task Velocity" },
    { key: "kpiApproval", label: "KPI Card: Pending Approvals" },
    { key: "kpiTodos", label: "KPI Card: Personal Checklist" },
    { key: "chartAttendance", label: "Graph: Workforce Attendance & Score Trend" },
    { key: "chartTasks", label: "Graph: Task Status Doughnut" },
    { key: "calendarWidget", label: "Widget: Executive Calendar" },
    { key: "activityFeed", label: "Widget: Live Enterprise Activity Feed" }
  ];

  el.innerHTML = `
    <div class="glass-card rounded-3xl p-6 max-w-3xl">
      <h4 class="text-base font-bold text-white mb-1">Dashboard Cards, Charts &amp; Widgets</h4>
      <p class="text-xs text-slate-400 mb-5">Toggle visibility of Command Center widgets in real time</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        ${items
          .map(
            (it) => `
          <label class="flex items-center justify-between p-4 rounded-2xl bg-[#060B19]/70 border border-white/10 cursor-pointer">
            <span class="text-xs font-semibold text-slate-200">${it.label}</span>
            <input type="checkbox" ${w[it.key] !== false ? "checked" : ""} onchange="toggleWidget('${it.key}', this.checked)" class="w-5 h-5 accent-[#D4AF37]" />
          </label>`
          )
          .join("")}
      </div>
    </div>
  `;
}

async function toggleWidget(key, val) {
  const next = { ...(STATE.config.widgets || {}), [key]: val };
  await saveConfig("widgets", next, `Widget "${key}" ${val ? "shown" : "hidden"}`);
}

function renderAdminRules(el) {
  const r = STATE.config.rules || {};
  el.innerHTML = `
    <div class="glass-card rounded-3xl p-6 max-w-3xl space-y-4">
      <h4 class="text-base font-bold text-white">Workflow Approval &amp; Notification Rules</h4>
      <label class="flex items-center justify-between p-4 rounded-2xl bg-[#060B19]/70 border border-white/10 cursor-pointer">
        <div>
          <p class="text-sm font-semibold text-white">Auto-Approve Leave &amp; Weekoff Requests</p>
          <p class="text-xs text-slate-400">Skip manager approval queue when employees apply for leave</p>
        </div>
        <input type="checkbox" ${r.autoApproveLeaves ? "checked" : ""} onchange="updateRule('autoApproveLeaves', this.checked)" class="w-5 h-5 accent-[#D4AF37]" />
      </label>

      <label class="flex items-center justify-between p-4 rounded-2xl bg-[#060B19]/70 border border-white/10 cursor-pointer">
        <div>
          <p class="text-sm font-semibold text-white">Auto-Approve Created Tasks</p>
          <p class="text-xs text-slate-400">Automatically mark new tasks as Approved upon creation</p>
        </div>
        <input type="checkbox" ${r.autoApproveTasks ? "checked" : ""} onchange="updateRule('autoApproveTasks', this.checked)" class="w-5 h-5 accent-[#D4AF37]" />
      </label>

      <label class="flex items-center justify-between p-4 rounded-2xl bg-[#060B19]/70 border border-white/10 cursor-pointer">
        <div>
          <p class="text-sm font-semibold text-white">Live Notification Alerts on Task Assignment</p>
          <p class="text-xs text-slate-400">Trigger instant header notification badge updates</p>
        </div>
        <input type="checkbox" ${r.notifyOnTaskAssign !== false ? "checked" : ""} onchange="updateRule('notifyOnTaskAssign', this.checked)" class="w-5 h-5 accent-[#D4AF37]" />
      </label>
    </div>
  `;
}

async function updateRule(key, val) {
  const next = { ...(STATE.config.rules || {}), [key]: val };
  await saveConfig("rules", next, `Workflow rule "${key}" updated`);
}

async function saveConfig(key, value, toastMsg) {
  try {
    await api("/api/config", { method: "PUT", body: JSON.stringify({ key, value }) });
    showToast(toastMsg, "gold");
    await loadBootstrapData();
  } catch (e) {
    showToast(e.message, "error");
  }
}

function renderCustomModule(vp, mod) {
  vp.innerHTML = `
    <div class="glass-card rounded-3xl p-10 text-center max-w-xl mx-auto">
      <div class="w-16 h-16 rounded-2xl gold-gradient text-[#060B19] text-2xl flex items-center justify-center mx-auto mb-4">
        <i class="fa-solid ${esc(mod ? mod.icon : "fa-layer-group")}"></i>
      </div>
      <h3 class="text-xl font-bold text-white">${esc(mod ? mod.name : "Custom Module")}</h3>
      <p class="text-xs text-slate-400 mt-2">This custom module was dynamically provisioned via Master Admin Studio and is active in your navigation &amp; role permission matrix.</p>
      <button onclick="selectTab('master_admin')" class="btn-gold px-5 py-2.5 rounded-xl text-xs mt-6">Configure in Master Admin Studio</button>
    </div>
  `;
}

// Boot on DOMContentLoaded
window.addEventListener("DOMContentLoaded", () => loadBootstrapData());
