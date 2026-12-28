import { expect, test } from 'vitest';
import { missing } from '../../scripts/si-puo-pubblicare.mjs';

const giro = (file, conclusion, ora = 10, event = 'pull_request') => ({ path: `.github/workflows/${file}`, event, conclusion, created_at: `2026-12-28T${ora}:00:00Z` });

test('si pubblica solo con tutte le prove superate, e conta l\'ultima esecuzione', () => {
  expect(missing([giro('prove.yml', 'success'), giro('ios-prova.yml', 'success')])).toEqual([]);
  expect(missing([giro('prove.yml', 'success'), giro('ios-prova.yml', 'failure')])).toEqual(['ios-prova.yml']);
  expect(missing([giro('ios-prova.yml', 'success', 12, 'workflow_dispatch'), giro('prove.yml', 'success'), giro('ios-prova.yml', 'failure', 11)])).toEqual([]);
  expect(missing([giro('prove.yml', 'success'), giro('prove.yml', 'failure', 11), giro('ios-prova.yml', 'success')])).toEqual(['prove.yml']);
});

test('una prova in corso, o la sola preparazione su main, non bastano', () => {
  expect(missing([giro('prove.yml', null), giro('ios-prova.yml', 'success', 10, 'push')])).toEqual(['prove.yml', 'ios-prova.yml']);
  expect(missing([])).toHaveLength(2);
});
