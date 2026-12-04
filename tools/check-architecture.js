#!/usr/bin/env node
// Architecture ratchet: enforces the rules in docs/architecture.md.
//
// Why: the same game rule kept being written in several places, and the copies
// drifted apart (koi-koi 2x skipped on some capture paths, #175; yaku points
// hardcoded in three files, #156/#158; two render-layer fields, #174). Budgets
// turn that drift into a build failure instead of a code-review opinion.
//
// Two kinds of budget live in tools/arch-budgets.json. Both only ever move DOWN:
//
// 1. files    - character budgets for orchestrators and game classes. New
//               behaviour goes into a new module (docs/architecture.md, "Where does
//               code go?"), not into these files. HEADROOM leaves room for wiring a
//               new module in; a feature will exceed it.
// 2. patterns - per-rule counts of known violations (RULES below). The count
//               may shrink, never grow. A rule at 0 is fully enforced: any match
//               fails. A rule with no entry in the JSON is treated as 0, so a new
//               rule has to be enrolled on purpose, at its honest count.
//
// Escape hatch: a line containing `arch-ok(<rule>): <reason>` is skipped for
// that rule. The reason is mandatory and is reviewed like code.
//
// Commands:
//   node tools/check-architecture.js            check (part of npm run build)
//   node tools/check-architecture.js --report   also list every match per rule
//   node tools/check-architecture.js --update   ratchet budgets down to current
//                                               values. Run ONLY after a deliberate
//                                               extraction or migration.

import { readFileSync, writeFileSync, readdirSync, statSync } from 'fs';
import { dirname, join, sep } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

export const HEADROOM = 1000;
export const OVERAGE_TOLERANCE = 300;

/**
 * Pattern rules. `scope` lists directories (or files) to scan, `exclude` lists paths
 * that legitimately own the pattern. Rule ids match docs/architecture.md.
 */
export const RULES = [
  {
    id: 'A2-mode-conditionals',
    title: 'Mode-specific branching outside src/modes/',
    scope: ['src'],
    exclude: ['src/modes'],
    pattern: /\b(?:currentGameMode|gameMode|mode)\s*[!=]==?\s*['"`](?:koikoi|sakura|hachihachi|match|shop)['"`]|\bis(?:Sakura|Hachihachi|HachiHachi|Match|Shop|KoiKoi|Koikoi)Mode\b|\binstanceof\s+(?:KoiKoiShop|KoiKoi|Sakura|HachiHachi|MatchGame)\b/,
    fix: 'Put mode differences in the mode descriptor (src/modes/) and dispatch through the registry.'
  },
  {
    id: 'A3-dom-in-game',
    title: 'DOM/browser access in game logic',
    scope: ['src/game'],
    exclude: [],
    pattern: /\b(?:document|window|localStorage|sessionStorage)\s*\.|\bgetElementById\b|\bgetContext\s*\(/,
    fix: 'Game classes emit events; UI modules in src/ui/ touch the DOM.'
  },
  {
    id: 'A4-card-value-literals',
    title: 'Card-type point values written outside src/data/',
    scope: ['src'],
    // AI files hold heuristic weights (how much the AI wants a card type), which
    // are tuning values, not game rules.
    exclude: ['src/data', 'src/game/AdvancedAI.js', 'src/game/HachiHachiAI.js'],
    pattern: /\b(?:bright|ribbon|animal|chaff)['"]?\s*:\s*-?\d+\b|\[CARD_TYPES\.[A-Z]+\]\s*:\s*-?\d+\b/,
    fix: 'Read card values from the shared table in src/data/.'
  },
  {
    id: 'A5-seat-ternaries',
    title: 'Player/opponent state picked with string ternaries',
    scope: ['src'],
    exclude: [],
    pattern: /===\s*['"](?:player|opponent)['"]\s*\?/,
    fix: 'Index per-seat state (this.seats[seat]) instead of branching on the player name.'
  },
  {
    id: 'A6-endround-calls',
    title: 'Round ended outside the rules core',
    scope: ['src'],
    exclude: [],
    pattern: /\.endRound\s*\(/,
    fix: 'Ask the mode\'s rules core (resolveScoring / afterCapture) to end the round.'
  },
  {
    id: 'A6-multiplier-flags',
    title: 'Koi-koi multiplier flags set outside the rules core',
    scope: ['src'],
    exclude: [],
    pattern: /GetsMultiplier\s*=(?!=)/,
    fix: 'Only resolveScoring() decides who gets the koi-koi multiplier.'
  },
  {
    id: 'A7-render-layer-writes',
    title: 'renderLayer/homeRenderLayer assigned outside Card3D',
    scope: ['src'],
    exclude: ['src/utils/Card3D.js'],
    pattern: /\.(?:renderLayer|homeRenderLayer)\s*=(?!=)/,
    fix: 'Use Card3D.setLayer() with a RENDER_LAYERS constant.'
  },
  {
    id: 'A8-message-literals',
    title: 'Player-facing text written inline in game logic',
    scope: ['src/game'],
    exclude: [],
    pattern: /\bthis\.message\s*=\s*[`'"]/,
    fix: 'Emit a prompt key + params; the text lives in src/data/copy.js.'
  },
  {
    id: 'A9-console-log',
    title: 'console.log instead of debugLogger',
    scope: ['src'],
    exclude: ['src/utils/DebugLogger.js'],
    pattern: /\bconsole\.log\s*\(/,
    fix: 'Use debugLogger.log(category, message, data).'
  }
];

/**
 * Remove // and /* *\/ comments so prose mentioning a pattern doesn't count.
 * Line structure is preserved so reported line numbers stay correct. String
 * literals are respected, so '//' inside a URL is not taken as a comment.
 */
export function stripComments(src) {
  let inBlock = false;
  return src.split('\n').map(line => {
    let out = '';
    let quote = null;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      const n = line[i + 1];
      if (inBlock) {
        if (c === '*' && n === '/') { inBlock = false; i++; }
        continue;
      }
      if (quote) {
        out += c;
        if (c === '\\') { out += n ?? ''; i++; continue; }
        if (c === quote) quote = null;
        continue;
      }
      if (c === '/' && n === '*') { inBlock = true; i++; continue; }
      if (c === '/' && n === '/') break;
      if (c === '"' || c === "'" || c === '`') quote = c;
      out += c;
    }
    return out;
  }).join('\n');
}

/** Matches of `rule` in one source text: [{ line, code }]. */
export function findMatches(src, rule) {
  const original = src.split('\n');
  const marker = `arch-ok(${rule.id.split('-')[0]})`;
  const markerFull = `arch-ok(${rule.id})`;
  const matches = [];
  stripComments(src).split('\n').forEach((code, i) => {
    const raw = original[i];
    if (raw.includes(marker) || raw.includes(markerFull)) return;
    if (rule.pattern.test(code)) matches.push({ line: i + 1, code: raw.trim() });
  });
  return matches;
}

function toPosix(p) {
  return p.split(sep).join('/');
}

function isExcluded(file, exclude) {
  return exclude.some(e => file === e || file.startsWith(e + '/'));
}

/** All .js files under the rule's scope, as root-relative POSIX paths. */
export function filesInScope(root, rule) {
  const files = [];
  const walk = (rel) => {
    if (isExcluded(rel, rule.exclude)) return;
    let st;
    try { st = statSync(join(root, rel)); } catch { return; }
    if (st.isDirectory()) {
      for (const entry of readdirSync(join(root, rel))) walk(toPosix(join(rel, entry)));
    } else if (rel.endsWith('.js')) {
      files.push(rel);
    }
  };
  rule.scope.forEach(walk);
  return files.sort();
}

/** { count, matches: [{ file, line, code }] } for one rule across the tree. */
export function scanRule(root, rule) {
  const matches = [];
  for (const file of filesInScope(root, rule)) {
    const src = readFileSync(join(root, file), 'utf8');
    for (const m of findMatches(src, rule)) matches.push({ file, ...m });
  }
  return { count: matches.length, matches };
}

/**
 * Compare current state against budgets. Pure apart from file reads, so tests
 * can run it against a fixture tree.
 */
export function evaluate(root, budgets, rules = RULES) {
  const results = { files: [], patterns: [], failed: false };
  const next = { files: {}, patterns: {} };

  for (const [file, budget] of Object.entries(budgets.files ?? {})) {
    const chars = readFileSync(join(root, file), 'utf8').length;
    const over = chars - budget;
    const status = over > OVERAGE_TOLERANCE ? 'fail' : over > 0 ? 'warn' : 'ok';
    if (status === 'fail') results.failed = true;
    results.files.push({ file, chars, budget, over, status });
    next.files[file] = Math.min(budget, chars + HEADROOM);
  }

  for (const rule of rules) {
    const budget = budgets.patterns?.[rule.id] ?? 0;
    const { count, matches } = scanRule(root, rule);
    const status = count > budget ? 'fail' : 'ok';
    if (status === 'fail') results.failed = true;
    results.patterns.push({ rule, count, budget, matches, status });
    next.patterns[rule.id] = Math.min(budget, count);
  }

  return { ...results, next };
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const budgetPath = join(root, 'tools', 'arch-budgets.json');
  const budgets = JSON.parse(readFileSync(budgetPath, 'utf8'));
  const report = process.argv.includes('--report');
  const update = process.argv.includes('--update');

  const { files, patterns, failed, next } = evaluate(root, budgets);

  console.log('File budgets (chars):');
  for (const f of files) {
    const tag = { ok: '  ok  ', warn: '  warn', fail: '  FAIL' }[f.status];
    const extra = f.over > 0 ? ` (+${f.over})` : '';
    console.log(`${tag}  ${f.file}: ${f.chars}/${f.budget}${extra}`);
  }

  console.log('\nPattern budgets (violations, may only shrink):');
  for (const p of patterns) {
    const tag = p.status === 'fail' ? '  FAIL' : p.budget === 0 ? '  0   ' : '  ok  ';
    console.log(`${tag}  ${p.rule.id}: ${p.count}/${p.budget}  ${p.rule.title}`);
    if (p.status === 'fail' || report) {
      const shown = report ? p.matches : p.matches.slice(-10);
      for (const m of shown) console.log(`          ${m.file}:${m.line}  ${m.code.slice(0, 110)}`);
      if (p.status === 'fail') console.log(`        fix: ${p.rule.fix}`);
    }
  }

  if (update) {
    writeFileSync(budgetPath, JSON.stringify(next, null, 2) + '\n');
    console.log('\nBudgets ratcheted down to current values (+ file headroom). Commit with the extraction.');
    return;
  }

  if (failed) {
    console.error('\nArchitecture check failed. See docs/architecture.md for where the code belongs.');
    console.error('Do not raise budgets in tools/arch-budgets.json to make this pass;');
    console.error('a justified file-budget raise needs a `budget(<file>): +N - <reason>` commit.');
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
