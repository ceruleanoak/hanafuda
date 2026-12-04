import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { stripComments, findMatches, evaluate, RULES, HEADROOM, OVERAGE_TOLERANCE } from '../tools/check-architecture.js';

const rule = (id) => RULES.find(r => r.id === id);

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'arch-'));
  for (const [path, src] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), src);
  }
  return root;
}

test('stripComments removes line and block comments but keeps line numbers', () => {
  const src = 'a(); // endRound()\n/* x.endRound()\n still comment */ b();\nc();';
  const out = stripComments(src).split('\n');
  assert.equal(out.length, 4);
  assert.equal(out[0].trim(), 'a();');
  assert.equal(out[1], '');
  assert.equal(out[2].trim(), 'b();');
});

test('stripComments does not treat // inside a string as a comment', () => {
  assert.equal(stripComments("const u = 'https://x.y'; z();"), "const u = 'https://x.y'; z();");
});

test('findMatches ignores matches in comments and honours arch-ok markers', () => {
  const r = rule('A6-endround-calls');
  const src = [
    'this.endRound();',
    '// this.endRound();',
    'this.endRound(); // arch-ok(A6): exhaustion path, migrated in phase 1',
    'this.endRound(); // arch-ok(A6-endround-calls): full id also works'
  ].join('\n');
  assert.deepEqual(findMatches(src, r).map(m => m.line), [1]);
});

test('A2 counts real game-mode comparisons, not option modes', () => {
  const r = rule('A2-mode-conditionals');
  const src = [
    "if (mode === 'match') {}",
    "if (this.currentGameMode !== 'sakura') {}",
    "if (gameState.isSakuraMode) {}",
    "if (game instanceof HachiHachi) {}",
    "if (mode === 'always') {}",
    "if (multiplierMode === '2x') {}"
  ].join('\n');
  assert.deepEqual(findMatches(src, r).map(m => m.line), [1, 2, 3, 4]);
});

test('A7 catches layer assignment but not comparison or config keys', () => {
  const r = rule('A7-render-layer-writes');
  const src = 'card.renderLayer = 3;\nif (card.renderLayer === 3) {}\nconst z = { renderLayer: 5 };\ncard.homeRenderLayer = 5;';
  assert.deepEqual(findMatches(src, r).map(m => m.line), [1, 4]);
});

test('evaluate fails when a pattern count grows past its budget', () => {
  const root = fixture({ 'src/game/A.js': 'x.endRound();\ny.endRound();\n' });
  try {
    const ok = evaluate(root, { patterns: { 'A6-endround-calls': 2 } }, [rule('A6-endround-calls')]);
    assert.equal(ok.failed, false);
    const tight = evaluate(root, { patterns: { 'A6-endround-calls': 1 } }, [rule('A6-endround-calls')]);
    assert.equal(tight.failed, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a rule missing from the budget file is enforced at zero', () => {
  const root = fixture({ 'src/game/A.js': 'x.endRound();\n' });
  try {
    const res = evaluate(root, { patterns: {} }, [rule('A6-endround-calls')]);
    assert.equal(res.failed, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('excluded owner files are not scanned', () => {
  const root = fixture({ 'src/utils/Card3D.js': 'this.renderLayer = 3;\n', 'src/utils/Other.js': 'c.renderLayer = 3;\n' });
  try {
    const res = evaluate(root, { patterns: {} }, [rule('A7-render-layer-writes')]);
    assert.equal(res.patterns[0].count, 1);
    assert.equal(res.patterns[0].matches[0].file, 'src/utils/Other.js');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('file budgets: tolerance warns, larger overage fails, --update only ratchets down', () => {
  const root = fixture({ 'src/main.js': 'x'.repeat(1000) });
  try {
    const atBudget = evaluate(root, { files: { 'src/main.js': 1000 } }, []);
    assert.equal(atBudget.files[0].status, 'ok');
    const within = evaluate(root, { files: { 'src/main.js': 1000 - OVERAGE_TOLERANCE } }, []);
    assert.equal(within.files[0].status, 'warn');
    assert.equal(within.failed, false);
    const over = evaluate(root, { files: { 'src/main.js': 1000 - OVERAGE_TOLERANCE - 1 } }, []);
    assert.equal(over.failed, true);

    const big = evaluate(root, { files: { 'src/main.js': 50000 } }, []);
    assert.equal(big.next.files['src/main.js'], 1000 + HEADROOM);
    const small = evaluate(root, { files: { 'src/main.js': 1500 } }, []);
    assert.equal(small.next.files['src/main.js'], 1500);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the real repository passes its own budgets', () => {
  // Guards against a budget file that was edited by hand into an inconsistent state.
  const root = join(import.meta.dirname, '..');
  const budgets = JSON.parse(readFileSync(join(root, 'tools', 'arch-budgets.json'), 'utf8'));
  const res = evaluate(root, budgets);
  const failing = [...res.files.filter(f => f.status === 'fail').map(f => f.file),
    ...res.patterns.filter(p => p.status === 'fail').map(p => p.rule.id)];
  assert.deepEqual(failing, []);
});
