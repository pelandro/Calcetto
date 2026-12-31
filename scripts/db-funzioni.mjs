// Le funzioni del database come sono adesso, in un file solo. Le migrazioni le ridefiniscono piu' volte:
// qui si legge la versione che conta. Serve il database locale acceso (npm run db:start).
import { mkdirSync, writeFileSync } from 'node:fs';
import pg from 'pg';

const db = new pg.Client({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' });
await db.connect();
const { rows } = await db.query(`
  select pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and p.prokind = 'f'
  order by n.nspname, p.proname, p.oid::regprocedure::text`);
await db.end();
mkdirSync('dist', { recursive: true });
writeFileSync('dist/funzioni.sql', `${rows.map((r) => `${r.def.trimEnd()};`).join('\n\n')}\n`);
console.log(`${rows.length} funzioni in dist/funzioni.sql`);
