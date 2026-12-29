import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createDb} from '../src/lib/db.ts';

const url=process.env.DATABASE_URL;
if(!url){console.error('DATABASE_URL is required.');process.exit(1);}
const sql=createDb(url,{max:1});
const dir=join(import.meta.dirname,'..','supabase','migrations');
await sql`create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
for(const file of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort()){
  const [done]=await sql`select 1 from public.schema_migrations where name=${file}`;
  if(done){console.log('skip',file);continue;}
  await sql.begin(async tx=>{await tx.unsafe(readFileSync(join(dir,file),'utf8'));await tx`insert into public.schema_migrations(name) values (${file})`;});
  console.log('applied',file);
}
await sql.end();
