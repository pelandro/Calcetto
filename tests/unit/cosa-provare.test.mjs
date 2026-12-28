import { describe, expect, it } from 'vitest';
import { areas, imported, touched } from '../../scripts/cosa-provare.mjs';

const repo = {
  'README.md': '',
  'docs/ARCHITETTURA.md': '',
  '.github/workflows/prove.yml': '',
  '.github/workflows/ios-prova.yml': '',
  '.github/workflows/testflight.yml': '',
  '.maestro/avvio.yaml': '',
  'app.config.ts': '',
  'assets/icon.png': '',
  'eslint.config.js': '',
  'package-lock.json': '',
  'scripts/cosa-provare.mjs': '',
  'scripts/db-start.mjs': '',
  'scripts/ios-compila.sh': '',
  'scripts/ios-simulatore.sh': '',
  'src/app/_layout.tsx': "import '@/theme/setup';\nimport {\n  Session,\n} from '@/state/session';\nimport type { Match } from '@/domain/types';",
  'src/app/(auth)/welcome.tsx': "export { default } from '../../ui/Welcome';",
  'src/app/match/new.tsx': "import { fee } from '@/lib/money';",
  'src/domain/types.ts': '',
  'src/lib/money.ts': '',
  'src/lib/storage.ts': '',
  'src/state/session.tsx': "const s = require('../lib/storage');",
  'src/theme/setup.ts': '',
  'src/ui/Welcome.tsx': '',
  'supabase/migrations/1.sql': '',
  'tests/db/match.test.ts': "import { ok } from './helpers';",
  'tests/db/helpers.ts': '',
  'tests/e2e/run.mjs': '',
  'tests/unit/domain.test.ts': '',
};
const of = (r) => areas(Object.keys(r), (f) => r[f], (f) => f in r);
const run = (...changed) => {
  const t = touched(changed, of(repo), of(repo));
  return Object.keys(t).filter((k) => t[k]);
};

describe('cosa provare', () => {
  it('niente, se cambiano solo documenti o flussi che non provano l\'app', () => {
    expect(run('README.md', 'docs/ARCHITETTURA.md', '.github/workflows/testflight.yml')).toEqual([]);
  });

  it('solo quello che dipende da cio\' che cambia', () => {
    expect(run('supabase/migrations/1.sql')).toEqual(['database', 'giro']);
    expect(run('tests/db/helpers.ts')).toEqual(['codice', 'database']);
    expect(run('tests/unit/domain.test.ts')).toEqual(['codice']);
    expect(run('tests/e2e/run.mjs')).toEqual(['codice', 'giro']);
    expect(run('src/lib/money.ts')).toEqual(['codice', 'giro']);
    expect(run('eslint.config.js')).toEqual(['codice']);
    expect(run('scripts/db-start.mjs')).toEqual(['codice', 'database', 'giro']);
  });

  it('l\'iPhone solo per l\'avvio e le schermate di accesso, qualunque strada facciano gli import', () => {
    for (const f of ['src/app/_layout.tsx', 'src/theme/setup.ts', 'src/state/session.tsx', 'src/lib/storage.ts', 'src/ui/Welcome.tsx'])
      expect(run(f), f).toEqual(['codice', 'giro', 'iphone']);
    expect(run('src/domain/types.ts')).toEqual(['codice', 'giro']);
    expect(run('.maestro/avvio.yaml', 'scripts/ios-simulatore.sh')).toEqual(['iphone']);
  });

  it('la parte nativa si ricompila solo per librerie, configurazione e icone', () => {
    expect(run('package-lock.json')).toEqual(['codice', 'database', 'giro', 'iphone', 'nativa']);
    expect(run('app.config.ts')).toEqual(['codice', 'giro', 'iphone', 'nativa']);
    expect(run('scripts/ios-compila.sh')).toEqual(['iphone', 'nativa']);
  });

  it('nel dubbio prova: file mai visti, file eliminati, questa scelta', () => {
    const now = { ...repo, 'qualcosa-di-nuovo.config.js': '' };
    expect(touched(['qualcosa-di-nuovo.config.js'], of(now), of(repo))).toMatchObject({ codice: true, giro: true });
    const { 'supabase/migrations/1.sql': _, ...without } = repo;
    expect(touched(['supabase/migrations/1.sql'], of(without), of(repo))).toMatchObject({ database: true, giro: true });
    expect(run('scripts/cosa-provare.mjs')).toEqual(['codice', 'database', 'giro', 'iphone']);
    expect(() => imported(['a.ts'], () => "import x from './sparito';", () => false)).toThrow('sparito');
  });
});
