export interface Env { DB: D1Database; }
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,authorization'}});
export default { async fetch(request:Request,env:Env):Promise<Response>{
 if(request.method==='OPTIONS') return new Response(null,{status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,authorization'}});
 const url=new URL(request.url);
 if(url.pathname==='/api/health') return json({ok:true,service:'universal-dashboard-api',version:'1.0.0'});
 if(url.pathname==='/api/modules'&&request.method==='GET') {const {results}=await env.DB.prepare('SELECT module_key,label,enabled,sort_order,config_json FROM modules ORDER BY sort_order').all();return json({items:results});}
 return json({error:'Not found'},404);
 }};
