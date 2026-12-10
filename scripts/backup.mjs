import { DatabaseSync, backup } from 'node:sqlite';
import { existsSync, chmodSync } from 'node:fs';
import { resolve } from 'node:path';
const source=process.env.DB_PATH, dest=process.argv[2];
if(!source || !dest || resolve(source)===resolve(dest) || existsSync(dest)) throw new Error('Usage: set DB_PATH, then npm run backup -- NEW_BACKUP_PATH');
const db=new DatabaseSync(source,{readOnly:true});
try {await backup(db,dest);chmodSync(dest,0o600);} finally {db.close();}
const check=new DatabaseSync(dest,{readOnly:true});
try {if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok') throw new Error('Backup integrity check failed');} finally {check.close();}
console.log('Verified database backup.');
