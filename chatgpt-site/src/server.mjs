const guestCookie='__Host-biou-partners-guest';

// Roles preview the demo within one isolated workspace.
export async function handle(req,env,assets,owner){
 const url=new URL(req.url);
 const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'private, no-store','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
 const send=(v,status=200)=>Response.json(v,{status,headers});
 if(url.pathname!=='/api/workspace'){
  if(!['GET','HEAD'].includes(req.method))return send({error:'Method not allowed.'},405);
  const key=url.pathname==='/'||/^\/p\/[A-Za-z0-9]{4,15}\/?$/.test(url.pathname)?'index.html':url.pathname.slice(1);
  if(!Object.hasOwn(assets,key))return send({error:'Not found.'},404);
  const [type,body]=assets[key];
  return new Response(req.method==='HEAD'?null:body,{headers:{...headers,'Content-Type':type+'; charset=utf-8','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"}});
 }
 if(!['GET','POST'].includes(req.method))return send({error:'Method not allowed.'},405);
 const role=url.searchParams.get('role')||'partner',pid=url.searchParams.get('partner')||'peak';
 if(!['admin','customer','partner'].includes(role))return send({error:'Invalid workspace.'},400);
 let workspace=owner;
 if(!workspace){
  const cookie=req.headers.get('cookie')?.split(/;\s*/).find(value=>value.startsWith(guestCookie+'='));
  let guest=cookie?.slice(guestCookie.length+1);
  if(!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(guest||'')){
   if(req.method==='POST')return send({error:'Reload the demo and allow cookies to save changes.'},400);
   guest=crypto.randomUUID();
   headers['Set-Cookie']=`${guestCookie}=${guest}; Path=/; Secure; HttpOnly; SameSite=Lax`;
  }
  workspace='guest:'+guest;
 }
 try{
  const db=env.DB;
  const stored=await db.prepare('SELECT revision, document FROM partner_workspace WHERE owner = ?').bind(workspace).first();
  const row=stored||{revision:0};
  const s=stored?JSON.parse(stored.document):initial();let result=null;
  const current=()=>({data:view(s,role,pid),revision:row.revision,today:dateKey(),result});
  if(req.method==='GET')return send(current());
  if(req.headers.get('origin')!==url.origin||!req.headers.get('content-type')?.startsWith('application/json'))return send({error:'Open the demo directly to continue.'},403);
  const raw=await req.text();if(raw.length>4000)return send({error:'Request too large.'},413);
  const {action,key,revision}=JSON.parse(raw);
  if(!/^[\w-]{10,64}$/.test(key)||!action?.type)return send({error:'Missing request reference.'},400);
  const prior=s.receipts.find(r=>r.key===key);
  if(prior){result=prior.result;return send(current())}
  if(revision!==row.revision)return send({error:'Another view updated the demo. Review the latest values and retry.'},409);
  if(role==='customer'&&!['visit','apply','book'].includes(action.type))return send({error:'Unavailable in checkout.'},403);
  if(role==='partner'&&!['seen','support','method','apply','visit','book'].includes(action.type))return send({error:'Use the admin preview for this action.'},403);
  try{result=act(s,action,role,pid)||null}catch(e){return send({error:e.message},422)}
  s.receipts.unshift({key,result});s.receipts=s.receipts.slice(0,150);
  const document=JSON.stringify(s);
  if(document.length>1300000)return send({error:'Demo capacity reached. Reset the demo from Admin settings.'},409);
  const update=stored
   ?await db.prepare('UPDATE partner_workspace SET document=?,revision=revision+1 WHERE owner=? AND revision=?').bind(document,workspace,row.revision).run()
   :await db.prepare('INSERT OR IGNORE INTO partner_workspace (owner,revision,document) VALUES (?,1,?)').bind(workspace,document).run();
  if(update.meta.changes!==1)return send({error:'A booking just changed. Refresh and try again.'},409);
  row.revision++;return send(current());
 }catch(e){
  if(e.message?.startsWith('That record'))return send({error:'Choose an available partner.'},404);
  return send({error:'The workspace could not be loaded. Please try again.'},503);
 }
}

