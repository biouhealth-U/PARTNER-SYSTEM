import fs from 'node:fs';
const tag='0000_partner_sandbox';
const schema='CREATE TABLE `partner_workspace` (\n  `owner` text PRIMARY KEY NOT NULL,\n  `revision` integer NOT NULL,\n  `document` text NOT NULL\n);\n';
const journal={version:'7',dialect:'sqlite',entries:[{idx:0,version:'6',when:1796700000000,tag,breakpoints:true}]};
for(const [path,value] of [['drizzle/'+tag+'.sql',schema],['drizzle/meta/_journal.json',JSON.stringify(journal,null,2)+'\n']]){
 if(path.endsWith('_journal.json') && fs.existsSync(path)){
  const saved=JSON.parse(fs.readFileSync(path,'utf8'));
  if(saved.entries[0]?.tag!==tag || saved.entries.some((e,i)=>e.idx!==i||!fs.existsSync('drizzle/'+e.tag+'.sql')))throw Error('Missing or unordered migration.');
  continue;
 }
 if(fs.existsSync(path)&&fs.readFileSync(path,'utf8')!==value)throw Error('Migration already exists; append a new version.');
 if(!fs.existsSync(path))fs.writeFileSync(path,value);
}
