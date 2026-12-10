import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
export function localBinding(file=':memory:'){
  const sql=new DatabaseSync(file);sql.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  sql.exec('CREATE TABLE IF NOT EXISTS local_desk_migrations(name TEXT PRIMARY KEY)');
  for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()){
    if(sql.prepare('SELECT 1 FROM local_desk_migrations WHERE name=?').get(name))continue;
    sql.exec('BEGIN');
    try{
      if(!(name.startsWith('0000_')&&sql.prepare("SELECT 1 FROM sqlite_master WHERE name='partner_workspace'").get()))sql.exec(readFileSync('drizzle/'+name,'utf8'));
      sql.prepare('INSERT INTO local_desk_migrations VALUES(?)').run(name);sql.exec('COMMIT');
    }catch(e){sql.exec('ROLLBACK');throw e;}
  }
  function make(q,args=[]){
    const exec=method=>sql.prepare(q)[method](...args);
    return {bind:(...v)=>make(q,v),first:()=>exec('get')??null,all:()=>({results:exec('all')}),run:()=>({meta:exec('run')})};
  }
  return {sql,prepare:make,batch(items){sql.exec('BEGIN');try{const r=items.map(s=>s.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}};
}
