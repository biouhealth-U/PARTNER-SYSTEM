import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';

export const day = 86400000;
export const id = () => randomUUID();
export const digest = value => createHash('sha256').update(value).digest('hex');
export function check(condition, message, status = 422) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
export function field(value, max = 100, optional = false) {
  const result = typeof value === 'string' ? value.trim() : '';
  check((optional || result.length > 0) && result.length <= max && !/[\x00-\x1f\x7f]/.test(result), 'Invalid text field');
  return result;
}
export function number(value, max = 100000000, min = 0) {
  check(Number.isSafeInteger(value) && value >= min && value <= max, 'Amount or count outside its allowed range');
  return value;
}
export function choice(value, options) {
  check(options.includes(value), 'Unsupported value');
  return value;
}
export function ref(value) {
  const result = field(value, 100);
  check(/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(result), 'Use an opaque reference');
  return result;
}
export function code(value) {
  const result = field(value, 32).toUpperCase();
  check(/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(result), 'Use 3–32 letters, digits or hyphens for a referral code');
  return result;
}
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
export function openDatabase(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');
  db.exec('CREATE TABLE IF NOT EXISTS migrations(version TEXT PRIMARY KEY)');
  const directory = new URL('../migrations/', import.meta.url);
  for (const file of readdirSync(directory).filter(name => /^\d+\.sql$/.test(name)).sort()) {
    transaction(db, () => {
      if (db.prepare('SELECT 1 FROM migrations WHERE version=?').get(file)) return;
      db.exec(readFileSync(new URL(file, directory), 'utf8'));
      db.prepare('INSERT INTO migrations VALUES(?)').run(file);
    });
  }
  return db;
}
export function audit(db, actor, action, entity, detail, now) {
  db.prepare('INSERT INTO audit(actor,action,entity,detail,created) VALUES(?,?,?,?,?)').run(actor, action, entity, detail, now);
}
export function one(db, sql, ...args) {
  const result = db.prepare(sql).get(...args);
  check(result, 'Record not found', 404);
  return result;
}
