import { DatabaseSync } from 'node:sqlite';
import { day } from '../src/db.mjs';
if(!process.env.DB_PATH) throw new Error('Set DB_PATH to the existing database');
const db=new DatabaseSync(process.env.DB_PATH);db.exec('PRAGMA busy_timeout=5000');
try {
  const result=db.prepare("UPDATE visits SET visitor='' WHERE visitor<>'' AND first<?").run(Date.now()-31*day);
  console.log('Expired browser pseudonyms removed:',result.changes);
} finally {db.close();}
