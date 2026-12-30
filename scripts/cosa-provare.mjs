/**
 * Decide quali prove servono a una pull request guardando i file che cambia rispetto a dove andra' unita.
 * Nel dubbio si prova: un file nuovo che nessuna regola conosce fa partire le prove, non le salta.
 * L'impronta di ogni prova dipende solo dai suoi file: se e' la stessa di una prova gia' superata, non si ripete.
 *
 *   node scripts/cosa-provare.mjs            (nei flussi di GitHub, su una pull request)
 *   node scripts/cosa-provare.mjs main       (in locale: cosa partirebbe unendo questo ramo a main)
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const { dirname, join } = posix;
const QUESTO = 'scripts/cosa-provare.mjs';
const oneOf = (...patterns) => (f) => patterns.some((p) => p.test(f));

/** I file che arrivano davvero dentro quelli di partenza, seguendo gli import. I soli tipi spariscono compilando. */
export function imported(start, read = (f) => readFileSync(f, 'utf8'), exists = existsSync) {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (!/\.[jt]sx?$/.test(file)) return;
    for (const [, type, name] of read(file).matchAll(/(?:\b(?:import|export)\s+(type\s)?[^;'"]*?from\s*|\bimport\s*\(?\s*|\brequire\(\s*)['"]([^'"]+)['"]/g)) {
      if (type || !/^(@\/|\.)/.test(name)) continue;
      const base = name.startsWith('@/') ? join('src', name.slice(2)) : join(dirname(file), name);
      const found = ['', '.ts', '.tsx', '.native.ts', '.native.tsx', '.ios.ts', '.ios.tsx', '/index.ts', '/index.tsx'].map((e) => base + e).filter((f) => /\.\w+$/.test(f) && exists(f));
      if (!found.length) throw new Error(`${file}: non trovo ${name}`);
      found.forEach(visit);
    }
  };
  start.forEach(visit);
  return seen;
}

/** Per ogni prova, i file da cui dipende il suo esito. */
export function areas(files, read, exists) {
  const inert = oneOf(/\.md$/, /^docs\//, /^invite-site\//, /^fastlane\//, /^\.gitignore$/, /^\.env\.example$/, /^scripts\/.*\.(sh|py)$/, /^\.maestro\//,
    /^\.github\/(?!workflows\/prove\.yml$)/);
  const database = oneOf(/^supabase\//, /^tests\/db\//, /^scripts\/db-start\.mjs$/, /^package(-lock)?\.json$/, /^vitest\.config\.mts$/, /^\.github\/workflows\/prove\.yml$/);
  const native = oneOf(/^package-lock\.json$/, /^app\.config\.ts$/, /^assets\/.*\.png$/, /^scripts\/ios-compila\.sh$/);
  const byTests = imported(files.filter((f) => /^tests\/db\/.*\.ts$/.test(f)), read, exists);
  // la prova su iPhone apre l'app e le schermate di accesso: contano quelle e tutto cio' che usano
  const opened = imported(files.filter((f) => /^src\/app\/(_layout|index|\(auth\)\/.*)\.tsx$/.test(f)), read, exists);
  const pick = (belongs) => files.filter((f) => f === QUESTO || belongs(f));
  return {
    codice: pick((f) => !inert(f) && !/^supabase\//.test(f)),
    database: pick((f) => database(f) || byTests.has(f)),
    giro: pick((f) => !inert(f) && !/^tests\/(db|unit)\//.test(f) && !/^(eslint|vitest)\.config\./.test(f) && !/^scripts\/(?!db-start\.mjs$)/.test(f)),
    iphone: pick((f) => native(f) || opened.has(f) || f === '.maestro/avvio.yaml' || /^scripts\/ios-/.test(f) || f === '.github/workflows/ios-prova.yml'),
    nativa: files.filter(native),
  };
}

/** Un file eliminato non e' piu' nell'elenco: contano anche le prove da cui dipendeva prima. */
export const touched = (changed, now, before) =>
  Object.fromEntries(Object.keys(now).map((k) => [k, changed.some((f) => now[k].includes(f) || before[k].includes(f))]));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 26 });
  const lines = (s) => s.split('\0').filter(Boolean);
  // su una pull request GitHub prepara gia' l'unione: il primo genitore e' il ramo di arrivo
  const base = process.argv[2] ? git('merge-base', process.argv[2], 'HEAD').trim() : process.env.GITHUB_EVENT_NAME === 'pull_request' ? 'HEAD^1' : null;
  const at = (rev) => {
    const tree = new Map(lines(git('ls-tree', '-r', '-z', rev)).map((l) => { const [info, name] = l.split('\t'); return [name, info]; }));
    const files = [...tree.keys()];
    return { tree, areas: areas(files, (f) => git('show', `${rev}:${f}`), (f) => tree.has(f)) };
  };
  const head = at('HEAD');
  const changed = base && lines(git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD'));
  // avviato a mano si prova tutto
  const needed = base ? touched(changed, head.areas, at(base).areas) : Object.fromEntries(Object.keys(head.areas).map((k) => [k, true]));
  const out = Object.entries(head.areas).flatMap(([k, files]) => [
    `${k}=${needed[k]}`,
    `${k}_impronta=${createHash('sha256').update(files.map((f) => `${head.tree.get(f)} ${f}`).join('\n')).digest('hex').slice(0, 20)}`,
  ]);
  console.log(`${changed ? `File cambiati: ${changed.length}` : 'Tutte le prove'}\n${out.join('\n')}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${out.join('\n')}\n`);
}
