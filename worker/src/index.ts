export interface Env {
  DB: D1Database;
  BOOTSTRAP_TOKEN: string;
  ALLOWED_ORIGIN?: string;
  ASSETS: Fetcher;
}

type UserRow = { id:string; uid:string; login_id:string; email:string; display_name:string; status:string; role_name:string };
const SESSION_SECONDS = 60 * 60 * 12;
const encoder = new TextEncoder();
const b64 = (bytes:Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64 = (value:string) => Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), c=>c.charCodeAt(0));
const randomToken = (bytes=32) => { const data=new Uint8Array(bytes); crypto.getRandomValues(data); return b64(data); };
const sha256 = async (value:string) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))));
const passwordHash = async (password:string) => {
  const salt=new Uint8Array(16); crypto.getRandomValues(salt);
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:210000},key,256);
  return `pbkdf2$210000$${b64(salt)}$${b64(new Uint8Array(bits))}`;
};
const verifyPassword = async (password:string, stored:string) => {
  try {
    const [kind,iterations,saltText,hashText]=stored.split('$');
    if(kind!=='pbkdf2'||!iterations||!saltText||!hashText) return false;
    const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
    const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unb64(saltText),iterations:Number(iterations)},key,256));
    const expected=unb64(hashText); if(bits.length!==expected.length) return false;
    let diff=0; for(let i=0;i<bits.length;i++) diff|=bits[i]^expected[i]; return diff===0;
  } catch { return false; }
};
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
const setCookie=(token:string)=>({ 'set-cookie':`${cookieName}=${token}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=${SESSION_SECONDS}` });
const clearCookie=()=>({ 'set-cookie':`${cookieName}=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0` });
const publicUser=(u:UserRow)=>({id:u.id,uid:u.uid,loginId:u.login_id,email:u.email,displayName:u.display_name,status:u.status,role:u.role_name});
async function getUser(request:Request,env:Env):Promise<UserRow|null>{
  const token=cookieValue(request); if(!token) return null;
  const tokenHash=await sha256(token);
  const row=await env.DB.prepare(`SELECT u.id,u.uid,u.login_id,u.email,u.display_name,u.status,COALESCE(r.name,'Employee') AS role_name
    FROM auth_sessions s JOIN users u ON u.id=s.user_id LEFT JOIN roles r ON r.id=u.role_id
    WHERE s.token_hash=? AND s.expires_at>? AND u.status='active'`).bind(tokenHash,new Date().toISOString()).first<UserRow>();
  return row||null;
}
async function createSession(userId:string,request:Request,env:Env){
  const token=randomToken(); const id=crypto.randomUUID(); const expires=new Date(Date.now()+SESSION_SECONDS*1000).toISOString();
  await env.DB.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)').bind(id,userId,await sha256(token),expires).run();
  return json(request,env,{ok:true},200,setCookie(token));
}
export default { async fetch(request:Request,env:Env):Promise<Response>{
  const url=new URL(request.url);
  if(request.method==='OPTIONS') return new Response(null,{status:204,headers:headersFor(request,env)});
  try {
    if(url.pathname==='/api/health') { await env.DB.prepare('SELECT 1 AS ok').first(); return json(request,env,{ok:true,service:'universal-task-api',version:'1.1.4'}); }
    if(url.pathname==='/api/auth/status'&&request.method==='GET'){
      const row=await env.DB.prepare('SELECT COUNT(*) AS total FROM users').first<{total:number}>();
      return json(request,env,{ok:true,needsBootstrap:(row?.total||0)===0});
    }
    if(url.pathname==='/api/auth/bootstrap'&&request.method==='POST'){
      const body=await readBody<{bootstrapToken:string;loginId:string;displayName:string;email:string;password:string}>(request);
      if(!body||!env.BOOTSTRAP_TOKEN||body.bootstrapToken!==env.BOOTSTRAP_TOKEN) return json(request,env,{error:'Invalid setup token.'},403);
      const total=await env.DB.prepare('SELECT COUNT(*) AS total FROM users').first<{total:number}>();
      if((total?.total||0)>0) return json(request,env,{error:'Initial setup is already completed.'},409);
      const loginId=body.loginId?.trim(); const displayName=body.displayName?.trim(); const email=body.email?.trim().toLowerCase(); const password=body.password||'';
      if(!loginId||loginId.length<4||!displayName||!email||!/^\S+@\S+\.\S+$/.test(email)||password.length<12) return json(request,env,{error:'Enter a User ID (at least 4 characters), name, valid email and password (at least 12 characters).'},400);
      const id=crypto.randomUUID(); const uid=crypto.randomUUID(); const hash=await passwordHash(password);
      await env.DB.prepare(`INSERT INTO users(id,uid,login_id,email,display_name,status,password_hash,role_id) VALUES(?,?,?,?,?,'active',?,'role-master-admin')`).bind(id,uid,loginId,email,displayName,hash).run();
      await env.DB.prepare('INSERT INTO audit_logs(id,actor_user_id,action,module_key,target_id,metadata_json) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),id,'MASTER_ADMIN_BOOTSTRAP','users',id,JSON.stringify({loginId})).run();
      const response=await createSession(id,request,env); return json(request,env,{ok:true,user:{id,uid,loginId,email,displayName,status:'active',role:'Master Admin'}},200,new Headers(response.headers));
    }
    if(url.pathname==='/api/auth/login'&&request.method==='POST'){
      const body=await readBody<{loginId:string;password:string}>(request); const loginId=body?.loginId?.trim()||''; const password=body?.password||'';
      if(!loginId||!password) return json(request,env,{error:'User ID and password are required.'},400);
      const ip=request.headers.get('CF-Connecting-IP')||'unknown'; const attemptKey=await sha256(`${ip}:${loginId.toLowerCase()}`); const now=Math.floor(Date.now()/1000);
      await env.DB.prepare(`INSERT INTO auth_attempts(attempt_key,window_started_at,attempts) VALUES(?,?,1)
        ON CONFLICT(attempt_key) DO UPDATE SET attempts=CASE WHEN window_started_at<? THEN 1 ELSE attempts+1 END,window_started_at=CASE WHEN window_started_at<? THEN excluded.window_started_at ELSE window_started_at END`).bind(attemptKey,now,now-900,now-900).run();
      const attempts=await env.DB.prepare('SELECT attempts,window_started_at FROM auth_attempts WHERE attempt_key=?').bind(attemptKey).first<{attempts:number;window_started_at:number}>();
      if(attempts && attempts.window_started_at>=now-900 && attempts.attempts>10) return json(request,env,{error:'Too many login attempts. Please try again after 15 minutes.'},429);
      const user=await env.DB.prepare(`SELECT u.id,u.uid,u.login_id,u.email,u.display_name,u.status,u.password_hash,COALESCE(r.name,'Employee') AS role_name
        FROM users u LEFT JOIN roles r ON r.id=u.role_id WHERE lower(u.login_id)=lower(?) OR lower(u.uid)=lower(?) LIMIT 1`).bind(loginId,loginId).first<UserRow&{password_hash:string|null}>();
      if(!user||user.status!=='active'||!user.password_hash||!(await verifyPassword(password,user.password_hash))) return json(request,env,{error:'Invalid User ID or password.'},401);
      await env.DB.prepare('DELETE FROM auth_attempts WHERE attempt_key=?').bind(attemptKey).run();
      const token=randomToken(); await env.DB.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)').bind(crypto.randomUUID(),user.id,await sha256(token),new Date(Date.now()+SESSION_SECONDS*1000).toISOString()).run();
      await env.DB.prepare('INSERT INTO audit_logs(id,actor_user_id,action,module_key,target_id) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),user.id,'LOGIN','auth',user.id).run();
      return json(request,env,{ok:true,user:publicUser(user)},200,setCookie(token));
    }
    if(url.pathname==='/api/auth/me'&&request.method==='GET'){
      const user=await getUser(request,env); if(!user) return json(request,env,{user:null},401); return json(request,env,{user:publicUser(user)});
    }
    if(url.pathname==='/api/auth/logout'&&request.method==='POST'){
      const token=cookieValue(request); if(token){const tokenHash=await sha256(token); const session=await env.DB.prepare('SELECT user_id FROM auth_sessions WHERE token_hash=?').bind(tokenHash).first<{user_id:string}>(); if(session){await env.DB.prepare('DELETE FROM auth_sessions WHERE token_hash=?').bind(tokenHash).run();await env.DB.prepare('INSERT INTO audit_logs(id,actor_user_id,action,module_key,target_id) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),session.user_id,'LOGOUT','auth',session.user_id).run();}}
      return json(request,env,{ok:true},200,clearCookie());
    }
    if(url.pathname==='/api/modules'&&request.method==='GET'){
      const user=await getUser(request,env); if(!user) return json(request,env,{error:'Authentication required.'},401);
      const {results}=await env.DB.prepare('SELECT module_key,label,enabled,sort_order,config_json FROM modules ORDER BY sort_order').all(); return json(request,env,{items:results});
    }
    if(url.pathname.startsWith('/api/')) return json(request,env,{error:'Not found'},404);
    return env.ASSETS.fetch(request);
  } catch(error){
    console.error('API error',error); return json(request,env,{error:'Server error. Check Worker logs and database migrations.'},500);
  }
}};
