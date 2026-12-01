import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';

type Env = { DB: D1Database; ASSETS: Fetcher };
type Vars = { user: {id:string;uid:string;name:string;email:string;role_id:string|null;role:string;permissions:string[]} };
const app = new Hono<{Bindings:Env;Variables:Vars}>();
app.use('*', cors({origin:(origin)=>origin || '*',credentials:true,allowMethods:['GET','POST','PUT','DELETE','OPTIONS'],allowHeaders:['Content-Type']}));
const json=(c:any,data:any,status=200)=>c.json(data,status);
const id=()=>crypto.randomUUID();
const hash=async (password:string)=>{const salt=crypto.getRandomValues(new Uint8Array(16));const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:100000,hash:'SHA-256'},key,256);const hex=(a:Uint8Array)=>[...a].map(x=>x.toString(16).padStart(2,'0')).join('');return `pbkdf2$100000$${hex(salt)}$${hex(new Uint8Array(bits))}`;};
const verify=async(password:string,stored:string)=>{const [scheme,rounds,saltHex,hashHex]=stored.split('$');if(scheme!=='pbkdf2')return false;const fromHex=(h:string)=>new Uint8Array(h.match(/.{2}/g)?.map(x=>parseInt(x,16))||[]);const salt=fromHex(saltHex);const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:Number(rounds),hash:'SHA-256'},key,256);const actual=new Uint8Array(bits),expected=fromHex(hashHex);return actual.length===expected.length&&actual.every((v,i)=>v===expected[i]);};
const audit=async (db:D1Database,userId:string|null,action:string,entity:string,entityId:string|null,details:unknown,ip:string|null)=>db.prepare('INSERT INTO audit_logs(id,user_id,action,entity,entity_id,details,ip) VALUES(?,?,?,?,?,?,?)').bind(id(),userId,action,entity,entityId,JSON.stringify(details??{}),ip).run();
app.use('/api/*',async(c,next)=>{if(['/api/auth/status','/api/auth/setup','/api/auth/login','/api/health'].includes(c.req.path))return next();const token=getCookie(c,'ut_session');if(!token)return json(c,{error:'Authentication required'},401);const row=await c.env.DB.prepare(`SELECT u.id,u.uid,u.name,u.email,u.role_id,u.duty_in,u.duty_out,u.manager_id,r.name AS role,r.permissions,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN roles r ON r.id=u.role_id WHERE s.id=?`).bind(token).first<any>();if(!row||new Date(row.expires_at)<new Date()){deleteCookie(c,'ut_session',{path:'/'});return json(c,{error:'Session expired'},401);}c.set('user',{...row,permissions:JSON.parse(row.permissions||'[]')});const adminOnly=['/api/users','/api/roles','/api/departments','/api/audit','/api/modules','/api/custom-fields','/api/settings','/api/dashboard'];if(adminOnly.some(p=>c.req.path===p||c.req.path.startsWith(p+'/'))&&!['Master Admin','Admin'].includes(row.role))return json(c,{error:'Administrator access required'},403);await next();});
app.get('/api/health',c=>json(c,{ok:true,app:'universaltask',version:'1.0.0'}));
app.get('/api/auth/status',async c=>{const x=await c.env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<any>();return json(c,{setupRequired:!x?.n});});
app.post('/api/auth/setup',async c=>{const count=await c.env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<any>();if(count?.n)return json(c,{error:'Initial setup has already been completed'},403);const b=await c.req.json<any>();if(!b.name||!b.email||!b.password||String(b.password).length<12)return json(c,{error:'Name, email and password (minimum 12 characters) are required'},400);const uid=String(b.uid||'MASTER-001').trim();const userId=id();await c.env.DB.prepare('INSERT INTO users(id,uid,name,email,password_hash,role_id) VALUES(?,?,?,?,?,?)').bind(userId,uid,b.name.trim(),b.email.toLowerCase().trim(),await hash(b.password),'role-master').run();await c.env.DB.prepare("UPDATE settings SET value='true' WHERE key='setup_complete'").run();const session=id();await c.env.DB.prepare('INSERT INTO sessions(id,user_id,expires_at) VALUES(?,?,?)').bind(session,userId,new Date(Date.now()+7*86400000).toISOString()).run();setCookie(c,'ut_session',session,{httpOnly:true,secure:new URL(c.req.url).protocol==='https:',sameSite:'Lax',path:'/',maxAge:604800});await audit(c.env.DB,userId,'INITIAL_SETUP','user',userId,{uid},c.req.header('CF-Connecting-IP')||null);return json(c,{ok:true});});
app.post('/api/auth/login',async c=>{const b=await c.req.json<any>();const identifier=String(b.identifier||b.email||'').trim();
const row=await c.env.DB.prepare("SELECT * FROM users WHERE (lower(email)=lower(?) OR lower(uid)=lower(?)) AND status='active'").bind(identifier,identifier).first<any>();if(!row||!await verify(String(b.password||''),row.password_hash))return json(c,{error:'Invalid email or password'},401);const sid=id();await c.env.DB.prepare('INSERT INTO sessions(id,user_id,expires_at) VALUES(?,?,?)').bind(sid,row.id,new Date(Date.now()+7*86400000).toISOString()).run();setCookie(c,'ut_session',sid,{httpOnly:true,secure:new URL(c.req.url).protocol==='https:',sameSite:'Lax',path:'/',maxAge:604800});await audit(c.env.DB,row.id,'LOGIN','session',sid,{},c.req.header('CF-Connecting-IP')||null);return json(c,{ok:true});});
app.post('/api/auth/logout',async c=>{const token=getCookie(c,'ut_session');if(token){await c.env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(token).run();await audit(c.env.DB,c.get('user').id,'LOGOUT','session',token,{},c.req.header('CF-Connecting-IP')||null);}deleteCookie(c,'ut_session',{path:'/'});return json(c,{ok:true});});
app.get('/api/auth/me',c=>json(c,{user:c.get('user')}));

// Employee attendance: date-based manual In then Out; validations run on the server.
app.get('/api/attendance',async c=>{
 const u=c.get('user'), admin=['Master Admin','Admin'].includes(u.role), boss=['HOD','Boss'].includes(u.role);
 const rows=admin
  ? await c.env.DB.prepare('SELECT a.*,e.name employee_name,e.uid FROM attendance_entries a JOIN users e ON e.id=a.user_id ORDER BY a.work_date DESC LIMIT 500').all()
  : boss
   ? await c.env.DB.prepare('SELECT DISTINCT a.*,e.name employee_name,e.uid FROM attendance_entries a JOIN users e ON e.id=a.user_id WHERE a.user_id=? OR e.manager_id=? OR EXISTS (SELECT 1 FROM user_departments target JOIN user_departments reviewer ON reviewer.department_id=target.department_id WHERE target.user_id=e.id AND reviewer.user_id=?) ORDER BY a.work_date DESC LIMIT 500').bind(u.id,u.id,u.id).all()
   : await c.env.DB.prepare('SELECT a.*,e.name employee_name,e.uid FROM attendance_entries a JOIN users e ON e.id=a.user_id WHERE a.user_id=? ORDER BY a.work_date DESC LIMIT 500').bind(u.id).all();
 return json(c,{items:rows.results});
});
app.post('/api/attendance',async c=>{
 const b=await c.req.json<any>(),u=c.get('user'),date=String(b.work_date||'').trim(),action=String(b.action||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json(c,{error:'Valid attendance date is required'},400);
 const target=String(b.user_id||u.id);
 if(target!==u.id&&!['Master Admin','Admin','HOD','Boss'].includes(u.role)) return json(c,{error:'Not allowed to record attendance for this employee'},403);
 const employee=await c.env.DB.prepare('SELECT id,duty_in,duty_out,manager_id FROM users WHERE id=? AND status=?').bind(target,'active').first<any>();
 if(!employee) return json(c,{error:'Employee not found or inactive'},404);
 const existing=await c.env.DB.prepare('SELECT * FROM attendance_entries WHERE user_id=? AND work_date=?').bind(target,date).first<any>();
 if(action==='in'){
  if(existing?.in_time) return json(c,{error:'In Time is already saved for this date'},409);
  if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(b.in_time||''))) return json(c,{error:'Enter In Time in valid HH:MM format'},400);
  await c.env.DB.prepare("INSERT INTO attendance_entries(id,user_id,work_date,in_time,status,created_by) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,work_date) DO UPDATE SET in_time=excluded.in_time,updated_at=CURRENT_TIMESTAMP").bind(id(),target,date,b.in_time,'pending',u.id).run();
 } else if(action==='out'){
  if(!existing?.in_time) return json(c,{error:'Save In Time before Out Time'},409);
  if(existing.out_time&&existing.status!=='rejected') return json(c,{error:'Out Time is already saved for this date'},409);
  if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(b.out_time||''))) return json(c,{error:'Enter Out Time in valid HH:MM format'},400);
  const scheduled=String(employee.duty_out||'19:00'), early=String(b.out_time)<scheduled;
  if(early&&!String(b.early_out_reason||'').trim()) return json(c,{error:'Early Departure Reason is compulsory when leaving before scheduled Out Time'},400);
  const breakMinutes=Number(b.break_minutes||0);
  if(!Number.isInteger(breakMinutes)||breakMinutes<0||breakMinutes>1440) return json(c,{error:'Invalid break duration'},400);
  if(breakMinutes>90&&!String(b.break_reason||'').trim()) return json(c,{error:'Break reason is compulsory when break exceeds 90 minutes'},400);
  await c.env.DB.prepare("UPDATE attendance_entries SET out_time=?,early_out_reason=?,break_minutes=?,break_reason=?,status='pending',reviewed_by=NULL,review_reason=NULL,updated_at=CURRENT_TIMESTAMP WHERE user_id=? AND work_date=?").bind(b.out_time,early?String(b.early_out_reason).trim():null,breakMinutes,b.break_reason?String(b.break_reason).trim():null,target,date).run();
 } else return json(c,{error:'Action must be in or out'},400);
 await audit(c.env.DB,u.id,'ATTENDANCE_'+action.toUpperCase(),'attendance',target,{work_date:date,action},c.req.header('CF-Connecting-IP')||null);
 return json(c,{ok:true});
});
app.post('/api/attendance/:id/review',async c=>{
 const u=c.get('user'),b=await c.req.json<any>();
 const row=await c.env.DB.prepare('SELECT a.*,e.manager_id FROM attendance_entries a JOIN users e ON e.id=a.user_id WHERE a.id=?').bind(c.req.param('id')).first<any>();
 if(!row) return json(c,{error:'Attendance record not found'},404);
 const isAdmin=['Master Admin','Admin'].includes(u.role);
 const isBoss=['HOD','Boss'].includes(u.role);
 const deptMatch=isBoss?await c.env.DB.prepare('SELECT 1 ok FROM user_departments target JOIN user_departments reviewer ON reviewer.department_id=target.department_id WHERE target.user_id=? AND reviewer.user_id=? LIMIT 1').bind(row.user_id,u.id).first<any>():null;
 if(!isAdmin&&row.manager_id!==u.id&&!deptMatch) return json(c,{error:'You are not authorised to review this attendance'},403);
 if(!['approved','rejected'].includes(b.status)) return json(c,{error:'Select approve or reject'},400);
 if(b.status==='rejected'&&!String(b.reason||'').trim()) return json(c,{error:'Rejection reason is required'},400);
 await c.env.DB.prepare('UPDATE attendance_entries SET status=?,reviewed_by=?,review_reason=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(b.status,u.id,String(b.reason||'').trim()||null,row.id).run();
 await audit(c.env.DB,u.id,'ATTENDANCE_'+b.status.toUpperCase(),'attendance',row.id,{reason:b.reason||''},c.req.header('CF-Connecting-IP')||null);
 return json(c,{ok:true});
});

app.get('/api/dashboard',async c=>{const [users,active,tasks,pending,attendance,todo]=await Promise.all(['SELECT COUNT(*) n FROM users','SELECT COUNT(*) n FROM users WHERE status=\'active\'','SELECT COUNT(*) n FROM records WHERE module=\'tasks\'','SELECT COUNT(*) n FROM records WHERE status=\'pending\'','SELECT COUNT(*) n FROM records WHERE module=\'attendance\' AND date(created_at)=date(\'now\')','SELECT COUNT(*) n FROM records WHERE module=\'todo\''].map(q=>c.env.DB.prepare(q).first<any>()));const recent=await c.env.DB.prepare('SELECT a.*,u.name FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 8').all();return json(c,{stats:{users:users?.n||0,active:active?.n||0,tasks:tasks?.n||0,pending:pending?.n||0,attendance:attendance?.n||0,todo:todo?.n||0},recent:recent.results});});
app.get('/api/users',async c=>{const r=await c.env.DB.prepare('SELECT u.id,u.uid,u.name,u.email,u.role_id,u.status,u.duty_in,u.duty_out,u.manager_id,u.created_at,r.name role FROM users u LEFT JOIN roles r ON r.id=u.role_id ORDER BY u.created_at DESC').all();return json(c,{items:r.results});});
app.post('/api/users',async c=>{const b=await c.req.json<any>();if(!b.uid||!b.name||!b.email||!b.password)return json(c,{error:'UID, name, email and temporary password are required'},400);if(String(b.password).length<12)return json(c,{error:'Password must be at least 12 characters'},400);const uid=id();try{await c.env.DB.prepare('INSERT INTO users(id,uid,name,email,password_hash,role_id,status,duty_in,duty_out,manager_id) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(uid,String(b.uid).trim(),String(b.name).trim(),String(b.email).toLowerCase().trim(),await hash(b.password),b.role_id||'role-employee',b.status||'active',b.duty_in||'11:00',b.duty_out||'19:00',b.manager_id||null).run();await audit(c.env.DB,c.get('user').id,'CREATE','user',uid,{uid:b.uid},c.req.header('CF-Connecting-IP')||null);return json(c,{ok:true,id:uid},201);}catch{return json(c,{error:'UID or email already exists'},409);}});
app.delete('/api/users/:id',async c=>{if(c.req.param('id')===c.get('user').id)return json(c,{error:'You cannot delete your own account'},400);const result=await c.env.DB.prepare('DELETE FROM users WHERE id=?').bind(c.req.param('id')).run();await audit(c.env.DB,c.get('user').id,'DELETE','user',c.req.param('id'),{},c.req.header('CF-Connecting-IP')||null);return json(c,{ok:!!result.meta.changes});});
app.put('/api/users/:id',async c=>{const b=await c.req.json<any>();const result=await c.env.DB.prepare('UPDATE users SET name=?,email=?,role_id=?,status=?,duty_in=?,duty_out=?,manager_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(String(b.name||'').trim(),String(b.email||'').toLowerCase().trim(),b.role_id||'role-employee',b.status==='inactive'?'inactive':'active',b.duty_in||'11:00',b.duty_out||'19:00',b.manager_id||null,c.req.param('id')).run();await audit(c.env.DB,c.get('user').id,'UPDATE','user',c.req.param('id'),b,c.req.header('CF-Connecting-IP')||null);return json(c,{ok:!!result.meta.changes});});

app.get('/api/departments',async c=>{
 const r=await c.env.DB.prepare('SELECT * FROM departments WHERE active=1 ORDER BY name').all();
 return json(c,{items:r.results});
});
app.post('/api/departments',async c=>{
 const b=await c.req.json<any>(),name=String(b.name||'').trim();
 if(!name) return json(c,{error:'Department name is required'},400);
 try { await c.env.DB.prepare('INSERT INTO departments(id,name) VALUES(?,?)').bind(id(),name).run(); return json(c,{ok:true}); }
 catch { return json(c,{error:'Department already exists'},409); }
});
app.get('/api/users/:id/departments',async c=>{
 const r=await c.env.DB.prepare('SELECT d.id,d.name FROM user_departments ud JOIN departments d ON d.id=ud.department_id WHERE ud.user_id=? ORDER BY d.name').bind(c.req.param('id')).all();
 return json(c,{items:r.results});
});
app.put('/api/users/:id/departments',async c=>{
 const b=await c.req.json<any>(),userId=c.req.param('id');
 if(!Array.isArray(b.department_ids)) return json(c,{error:'Department list is required'},400);
 await c.env.DB.prepare('DELETE FROM user_departments WHERE user_id=?').bind(userId).run();
 for(const depId of [...new Set(b.department_ids.map(String))]) {
  const dep=await c.env.DB.prepare('SELECT id FROM departments WHERE id=? AND active=1').bind(depId).first();
  if(dep) await c.env.DB.prepare('INSERT OR IGNORE INTO user_departments(user_id,department_id) VALUES(?,?)').bind(userId,depId).run();
 }
 await audit(c.env.DB,c.get('user').id,'ASSIGN_DEPARTMENTS','user',userId,{department_ids:b.department_ids},c.req.header('CF-Connecting-IP')||null);
 return json(c,{ok:true});
});

app.get('/api/roles',async c=>{const r=await c.env.DB.prepare('SELECT * FROM roles ORDER BY is_system DESC,name').all();return json(c,{items:r.results.map((x:any)=>({...x,permissions:JSON.parse(x.permissions||'[]')}))});});
app.post('/api/roles',async c=>{const b=await c.req.json<any>();if(!b.name)return json(c,{error:'Role name is required'},400);try{await c.env.DB.prepare('INSERT INTO roles(id,name,permissions) VALUES(?,?,?)').bind(id(),b.name.trim(),JSON.stringify(b.permissions||[])).run();return json(c,{ok:true});}catch{return json(c,{error:'Role already exists'},409);}});
app.get('/api/records/:module',async c=>{const m=c.req.param('module');const u=c.get('user');const admin=['Master Admin','Admin'].includes(u.role);const sql='SELECT r.*,u.name creator,a.name assignee FROM records r LEFT JOIN users u ON u.id=r.created_by LEFT JOIN users a ON a.id=r.assigned_to WHERE r.module=?'+(admin?'':' AND (r.created_by=? OR r.assigned_to=?)')+' ORDER BY r.created_at DESC LIMIT 500';const r=admin?await c.env.DB.prepare(sql).bind(m).all():await c.env.DB.prepare(sql).bind(m,u.id,u.id).all();return json(c,{items:r.results.map((x:any)=>({...x,data:JSON.parse(x.data||'{}')}))});});
app.post('/api/records/:module',async c=>{const m=c.req.param('module');const b=await c.req.json<any>();if(!b.title?.trim())return json(c,{error:'Title is required'},400);const rid=id();await c.env.DB.prepare('INSERT INTO records(id,module,title,data,status,created_by,assigned_to,due_date) VALUES(?,?,?,?,?,?,?,?)').bind(rid,m,b.title.trim(),JSON.stringify(b.data||{}),b.status||'pending',c.get('user').id,b.assigned_to||null,b.due_date||null).run();await audit(c.env.DB,c.get('user').id,'CREATE',m,rid,{title:b.title},c.req.header('CF-Connecting-IP')||null);return json(c,{ok:true,id:rid},201);});
app.put('/api/records/:module/:id',async c=>{const b=await c.req.json<any>();await c.env.DB.prepare('UPDATE records SET title=?,data=?,status=?,assigned_to=?,due_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND module=?').bind(b.title,b.data?JSON.stringify(b.data):'{}',b.status||'pending',b.assigned_to||null,b.due_date||null,c.req.param('id'),c.req.param('module')).run();await audit(c.env.DB,c.get('user').id,'UPDATE',c.req.param('module'),c.req.param('id'),b,c.req.header('CF-Connecting-IP')||null);return json(c,{ok:true});});
app.delete('/api/records/:module/:id',async c=>{await c.env.DB.prepare('DELETE FROM records WHERE id=? AND module=?').bind(c.req.param('id'),c.req.param('module')).run();await audit(c.env.DB,c.get('user').id,'DELETE',c.req.param('module'),c.req.param('id'),{},c.req.header('CF-Connecting-IP')||null);return json(c,{ok:true});});
app.get('/api/custom-fields/:module',async c=>{const r=await c.env.DB.prepare('SELECT * FROM custom_fields WHERE module=? ORDER BY sort_order,label').bind(c.req.param('module')).all();return json(c,{items:r.results.map((x:any)=>({...x,options:JSON.parse(x.options||'[]')}))});});
app.post('/api/custom-fields/:module',async c=>{const b=await c.req.json<any>();if(!b.label||!['text','number','date','select','textarea','checkbox'].includes(b.field_type))return json(c,{error:'Valid label and field type are required'},400);await c.env.DB.prepare('INSERT INTO custom_fields(id,module,label,field_type,required,options) VALUES(?,?,?,?,?,?)').bind(id(),c.req.param('module'),b.label,b.field_type,b.required?1:0,JSON.stringify(b.options||[])).run();return json(c,{ok:true});});
app.get('/api/modules',async c=>{const r=await c.env.DB.prepare('SELECT * FROM modules ORDER BY rowid').all();return json(c,{items:r.results.map((x:any)=>({...x,config:JSON.parse(x.config||'{}')}))});});
app.put('/api/modules/:key',async c=>{const b=await c.req.json<any>();await c.env.DB.prepare('UPDATE modules SET label=?,enabled=?,config=? WHERE key=?').bind(b.label,b.enabled?1:0,JSON.stringify(b.config||{}),c.req.param('key')).run();return json(c,{ok:true});});
app.get('/api/settings',async c=>{const r=await c.env.DB.prepare('SELECT * FROM settings').all();return json(c,{items:r.results});});
app.put('/api/settings/:key',async c=>{const b=await c.req.json<any>();await c.env.DB.prepare('INSERT INTO settings(key,value,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP').bind(c.req.param('key'),JSON.stringify(b.value)).run();return json(c,{ok:true});});
app.get('/api/audit',async c=>{const r=await c.env.DB.prepare('SELECT a.*,u.name,u.uid FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 300').all();return json(c,{items:r.results});});
app.get('*',async c=>c.env.ASSETS.fetch(c.req.raw));
export default app;
