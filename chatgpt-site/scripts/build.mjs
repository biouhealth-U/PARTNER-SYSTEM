import fs from 'node:fs';
import path from 'node:path';
const read=f=>fs.readFileSync(f,'utf8');
const mime={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',svg:'image/svg+xml',txt:'text/plain; charset=utf-8',md:'text/plain; charset=utf-8',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
const oldMime={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',txt:'text/plain'};
const legacy=Object.fromEntries(fs.readdirSync('web').map(n=>[n,[oldMime[n.split('.').at(-1)],read('web/'+n)]]));
const assets={};
for(const dir of ['desk/web','desk/docs'])for(const n of fs.readdirSync(dir)){
 const ext=n.split('.').at(-1),binary=ext==='docx';assets[n]=[mime[ext],binary?fs.readFileSync(dir+'/'+n).toString('base64'):read(dir+'/'+n),binary];
}
const modules=new Map();let output='';
function add(filename){
 filename=path.posix.normalize(filename);if(modules.has(filename))return modules.get(filename);
 const name='module_'+filename.replace(/\W/g,'_');modules.set(filename,name);
 const exports=[];
 const text=read(filename).replace(/^import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"];?\s*$/gm,(_,items,from)=>{
  const target=add(path.posix.join(path.posix.dirname(filename),from));return 'const {'+items+'}='+target+';';
 }).replace(/^export\s+(?=(?:async\s+)?function\s+(\w+)|class\s+(\w+)|const\s+(\w+))/gm,(_,a,b,c)=>{exports.push(a??b??c);return '';});
 if(/^import\s/m.test(text)||/^export\s/m.test(text))throw Error('Unhandled module syntax in '+filename);
 output+='\nconst '+name+'=(()=>{\n'+text+'\nreturn {'+exports.join(',')+'};})();\n';
 return name;
}
const worker=add('desk/worker.mjs');
const old=read('src/model.mjs')+'\n'+read('src/server.mjs');
output+='\nconst legacyHandle=(()=>{'+old.replace(/^export /gm,'')+'\nreturn handle;})();';
output+='\nconst oldAssets='+JSON.stringify(legacy)+';\nconst assets='+JSON.stringify(assets)+';\nconst example='+read('desk/fixtures/example.json')+';\n';
output+=`export default {async fetch(request,env){
 const u=new URL(request.url);
 if(u.pathname==='/prototype'||u.pathname==='/prototype/'){u.pathname='/';return legacyHandle(new Request(u,request),env,oldAssets,request.headers.get('oai-authenticated-user-id'));}
 if(u.pathname==='/api/workspace'||u.pathname.startsWith('/p/')||Object.hasOwn(oldAssets,u.pathname.slice(1))&&u.pathname!=='/index.html')return legacyHandle(request,env,oldAssets,request.headers.get('oai-authenticated-user-id'));
 if(u.pathname==='/index.html'){u.pathname='/';request=new Request(u,request);}
 return `+worker+`.deskFetch(request,env,assets,example);
}};\n`;
fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('dist/.openai',{recursive:true});
fs.writeFileSync('dist/server/index.js',output);
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');fs.cpSync('drizzle','dist/drizzle',{recursive:true});
console.log('Built Partner Desk and booking workshop:',Buffer.byteLength(output),'bytes.');
