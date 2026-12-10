export const day=86400000;
export const id=()=>crypto.randomUUID();
export async function digest(text) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export function check(valid,message,status=422){if(!valid)throw Object.assign(new Error(message),{status});}
export function field(value,max=100,optional=false){
  const s=typeof value==='string'?value.trim():'';
  check((optional||s.length)&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s),'Invalid text field');return s;
}
export function choice(value,options){check(options.includes(value),'Unsupported value');return value;}
export function number(value,max=100000000,min=0){check(Number.isSafeInteger(value)&&value>=min&&value<=max,'Amount or count outside its allowed range');return value;}
export function ref(value){const s=field(value,100);check(/^[a-z0-9][a-z0-9_.:-]*$/i.test(s),'Use an opaque reference');return s;}
export function code(value){const s=field(value,32).toUpperCase();check(/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(s),'Use 3–32 letters, digits or hyphens for a referral code');return s;}
export async function one(db,query,...args){const row=await db.prepare(query).get(...args);check(row,'Record not found',404);return row;}
export function audit(db,actor,action,entity,detail,now){db.prepare('INSERT INTO audit(actor,action,entity,detail,created) VALUES(?,?,?,?,?)').run(actor,action,entity,detail,now);}
export function transaction(db,fn){return db.atomic(fn);}
export class DeskDB {
  constructor(binding){this.binding=binding;this.session=binding.withSession?binding.withSession('first-primary'):binding;this.pending=null;}
  prepare(sql){
    const bind=args=>{
      let query=sql, values=args;
      if(args.length===1&&args[0]&&typeof args[0]==='object'){
        values=[];query=sql.replace(/\?(\d+)/g,(_,n)=>{values.push(args[0][n]);return '?';});
      }
      const p=this.session.prepare(query);return values.length?p.bind(...values):p;
    };
    return {
      get:(...args)=>bind(args).first(),
      all:async(...args)=>(await bind(args).all()).results,
      run:(...args)=>{check(this.pending,'Mutation outside an atomic operation',500);this.pending.push(bind(args));}
    };
  }
  async atomic(fn){
    if(this.pending)return fn();
    for(let attempt=0;attempt<4;attempt++){
      const {next}=await this.session.prepare('SELECT COALESCE(MAX(revision),0)+1 AS next FROM desk_revisions').first();
      this.pending=[];
      try {
        const result=await fn();
        if(this.pending.length){await this.session.batch([this.session.prepare('INSERT INTO desk_revisions(revision) VALUES(?)').bind(next),...this.pending]);}
        return result;
      } catch(error) {
        if(!String(error.message).includes('desk_revisions.revision'))throw error;
        if(attempt===3)check(false,'Another change was saved. Refresh and retry.',409);
      } finally{this.pending=null;}
    }
  }
}
