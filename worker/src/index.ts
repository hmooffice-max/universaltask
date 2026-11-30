export interface Env {
  DB: D1Database;
  BOOTSTRAP_TOKEN: string;
  ALLOWED_ORIGIN?: string;
  ASSETS: Fetcher;
}

type LegacyUser = { id:string; employee_code:string; name:string; email:string|null; status:string; role:string; password_hash:string|null; password_salt:string|null };
type SessionUser = { id:string; employee_code:string; name:string; email:string|null; status:string; role:string };
const SESSION_SECONDS = 60 * 60 * 12;
const encoder = new TextEncoder();
const b64 = (bytes:Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64 = (value:string) => Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), c=>c.charCodeAt(0));
const randomToken = (bytes=32) => { const data=new Uint8Array(bytes); crypto.getRandomValues(data); return b64(data); };
const sha256 = async (value:string) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))));
async function makePasswordHash(password:string){
  const salt=new Uint8Array(16); crypto.getRandomValues(salt);
  const iterations=210000;
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations},key,256));
  return {hash:`pbkdf2$${iterations}$${b64(salt)}$${b64(bits)}`,salt:b64(salt)};
}
async function verifyPassword(password:string,stored:string|null){
  try {
    if(!stored) return false;
    const [kind,iterationText,saltText,hashText]=stored.split('$');
    const iterations=Number(iterationText);
    if(kind!=='pbkdf2'||!Number.isInteger(iterations)||iterations<100000||iterations>1000000||!saltText||!hashText) return false;
    const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
    const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unb64(saltText),iterations},key,256));
    const expected=unb64(hashText); if(bits.length!==expected.length) return false;
    let diff=0; for(let i=0;i<bits.length;i++) diff|=bits[i]^expected[i]; return diff===0;
  } catch { return false; }
}
const cookieName='ud_session';
const cookieValue=(request:Request) => request.headers.get('Cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(`${cookieName}=`))?.slice(cookieName.length+1) || '';
const headersFor=(request:Request,env:Env) => {
  const origin=request.headers.get('Origin')||'';
  const allowed=env.ALLOWED_ORIGIN||new URL(request.url).origin;
  const headers=new Headers({'content-type':'application/json; charset=utf-8','vary':'Origin','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type','access-control-allow-credentials':'true'});
  if(origin && origin===allowed) headers.set('access-control-allow-origin',origin);
  return headers;
};
const json=(request:Request,env:Env,data:unknown,status=200,extra?:HeadersInit) => {
  const headers=headersFor(request,env); if(extra) new Headers(extra).forEach((v,k)=>headers.set(k,v));
  return new Response(JSON.stringify(data),{status,headers});
};
const readBody=async<T>(request:Request):Promise<T|null>=>{try{return await request.json() as T}catch{return null}};
const setCookie=(token:string)=>({ 'set-cookie':`${cookieName}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_SECONDS}` });
const clearCookie=()=>({ 'set-cookie':`${cookieName}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0` });
const publicUser=(u:SessionUser)=>({id:u.id,uid:u.id,loginId:u.employee_code,email:u.email||'',displayName:u.name,status:u.status,role:u.role==='master_admin'?'Master Admin':u.role});
async function getUser(request:Request,env:Env):Promise<SessionUser|null>{
  const token=cookieValue(request); if(!token) return null;
  const tokenHash=await sha256(token);
  const row=await env.DB.prepare(`SELECT u.id,u.employee_code,u.name,u.email,u.status,u.role
    FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>? AND u.status='active'`).bind(tokenHash,new Date().toISOString()).first<SessionUser>();
  return row||null;
}
async function issueSession(userId:string,request:Request,env:Env,user:SessionUser){
  const token=randomToken();
  await env.DB.prepare('INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)').bind(crypto.randomUUID(),userId,await sha256(token),new Date(Date.now()+SESSION_SECONDS*1000).toISOString()).run();
  await env.DB.prepare('INSERT INTO audit_logs(id,actor_id,action,entity_type,entity_id,details,created_at) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),userId,'LOGIN','auth',userId,'{}',new Date().toISOString()).run();
  return json(request,env,{ok:true,user:publicUser(user)},200,setCookie(token));
}
export default { async fetch(request:Request,env:Env):Promise<Response>{
  const url=new URL(request.url);
  if(request.method==='OPTIONS') return new Response(null,{status:204,headers:headersFor(request,env)});
  try {
    if(url.pathname==='/api/health') { await env.DB.prepare('SELECT 1 AS ok').first(); return json(request,env,{ok:true,service:'universal-task-api',version:'1.1.5-legacy-auth'}); }
    if(url.pathname==='/api/auth/status'&&request.method==='GET'){
      const row=await env.DB.prepare('SELECT COUNT(*) AS total FROM users').first<{total:number}>();
      return json(request,env,{ok:true,needsBootstrap:(row?.total||0)===0});
    }
    // One-time password reset for the existing MASTER-ADMIN row. Requires the Worker secret, never a DB reset.
    if(url.pathname==='/api/auth/reset-master-password'&&request.method==='POST'){
      const body=await readBody<{bootstrapToken:string;password:string}>(request);
      if(!body||!env.BOOTSTRAP_TOKEN||body.bootstrapToken!==env.BOOTSTRAP_TOKEN) return json(request,env,{error:'Invalid reset token.'},403);
      const password=body.password||'';
      if(password.length<12||password.length>128) return json(request,env,{error:'New password must be 12 to 128 characters.'},400);
      const user=await env.DB.prepare("SELECT id,employee_code,name,email,status,role,password_hash,password_salt FROM users WHERE employee_code='MASTER-ADMIN' LIMIT 1").first<LegacyUser>();
      if(!user) return json(request,env,{error:'MASTER-ADMIN account was not found. No data was changed.'},404);
      if(user.role!=='master_admin'||user.status!=='active') return json(request,env,{error:'The MASTER-ADMIN account is not active or does not have the expected role. No data was changed.'},409);
      const {hash,salt}=await makePasswordHash(password);
      await env.DB.prepare("UPDATE users SET password_hash=?,password_salt=?,updated_at=? WHERE id=? AND employee_code='MASTER-ADMIN'").bind(hash,salt,new Date().toISOString(),user.id).run();
      await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id).run();
      await env.DB.prepare('INSERT INTO audit_logs(id,actor_id,action,entity_type,entity_id,details,created_at) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),user.id,'MASTER_ADMIN_PASSWORD_RESET','auth',user.id,'Password reset using protected bootstrap token',new Date().toISOString()).run();
      return json(request,env,{ok:true,message:'Master Admin password reset successfully. Sign in using MASTER-ADMIN and your new password.'});
    }
    if(url.pathname==='/api/auth/login'&&request.method==='POST'){
      const body=await readBody<{loginId:string;password:string}> (request);
      const loginId=body?.loginId?.trim()||''; const password=body?.password||'';
      if(!loginId||!password) return json(request,env,{error:'User ID and password are required.'},400);
      const user=await env.DB.prepare(`SELECT id,employee_code,name,email,status,role,password_hash,password_salt
        FROM users WHERE lower(employee_code)=lower(?) OR lower(email)=lower(?) LIMIT 1`).bind(loginId,loginId).first<LegacyUser>();
      if(!user||user.status!=='active'||!(await verifyPassword(password,user.password_hash))) return json(request,env,{error:'Invalid User ID or password.'},401);
      const now=Math.floor(Date.now()/1000); const attemptKey=await sha256(`${request.headers.get('CF-Connecting-IP')||'unknown'}:${loginId.toLowerCase()}`);
      await env.DB.prepare(`INSERT INTO login_attempts(attempt_key,attempts,window_started_at,locked_until) VALUES(?,0,?,NULL) ON CONFLICT(attempt_key) DO NOTHING`).bind(attemptKey,now).run();
      const attempt=await env.DB.prepare('SELECT attempts,window_started_at,locked_until FROM login_attempts WHERE attempt_key=?').bind(attemptKey).first<{attempts:number;window_started_at:number;locked_until:number|null}>();
      if(attempt?.locked_until&&attempt.locked_until>now) return json(request,env,{error:'Too many login attempts. Please try again later.'},429);
      await env.DB.prepare('UPDATE login_attempts SET attempts=0,window_started_at=?,locked_until=NULL WHERE attempt_key=?').bind(now,attemptKey).run();
      return issueSession(user.id,request,env,user);
    }
    if(url.pathname==='/api/auth/me'&&request.method==='GET'){
      const user=await getUser(request,env); if(!user) return json(request,env,{user:null},401); return json(request,env,{user:publicUser(user)});
    }
    if(url.pathname==='/api/auth/logout'&&request.method==='POST'){
      const token=cookieValue(request);
      if(token){const tokenHash=await sha256(token); const session=await env.DB.prepare('SELECT user_id FROM sessions WHERE token_hash=?').bind(tokenHash).first<{user_id:string}>(); if(session){await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(tokenHash).run();await env.DB.prepare('INSERT INTO audit_logs(id,actor_id,action,entity_type,entity_id,details,created_at) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),session.user_id,'LOGOUT','auth',session.user_id,'{}',new Date().toISOString()).run();}}
      return json(request,env,{ok:true},200,clearCookie());
    }
    if(url.pathname==='/api/modules'&&request.method==='GET'){
      const user=await getUser(request,env); if(!user) return json(request,env,{error:'Authentication required.'},401);
      return json(request,env,{items:[]});
    }
    if(url.pathname.startsWith('/api/')) return json(request,env,{error:'Not found'},404);
    return env.ASSETS.fetch(request);
  } catch(error){
    console.error('API error',error); return json(request,env,{error:'Server error. Check Worker logs.'},500);
  }
}};
