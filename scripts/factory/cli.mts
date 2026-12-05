#!/usr/bin/env node
// CLI de la fabrica. Uso: scripts/dev.sh factory <comando> ...  (ver docs/factory/README.md)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDag, checkPath, dirtyEntries } from './dag.mts';
import type { DagOptions, DagSpec } from './dag.mts';
import { APPROVED_ACTIONS, checkActions } from './allowlist.mts';
import { appendEvent, checkLedger, readLedger } from './ledger.mts';
import { checkLicenciasSync, checkLicenses, loadSboms } from './licenses.mts';
import { computeMetrics } from './metrics.mts';
import { redGreen, sha256Of } from './runner.mts';
import type { RedGreenInput } from './runner.mts';
import { renderPrDraft } from './prdraft.mts';
import type { Artifact, PrDraftInput } from './prdraft.mts';
import type { ReviewRecord } from './review.mts';
import type { RunState } from './types.mts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const WHITELIST = ['scripts/factory/', 'docs/factory/', 'frontend/src/features/factory/'] as const;
const OPTS: DagOptions = { repoRoot: ROOT, whitelist: WHITELIST };

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8')) as unknown;
}

function out(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function fail(msg: string): never {
  process.stderr.write(`factory: ${msg}\n`);
  process.exit(1);
}

function cmdPlan(args: string[]): void {
  const file = args[0];
  if (!file) fail('uso: plan <dag.json> [--write <runDir>]');
  const spec = readJson(file) as DagSpec;
  const res = checkDag(spec, OPTS);
  const writeIdx = args.indexOf('--write');
  if (!res.ok) {
    out({ ok: false, errors: res.errors, dry_run: writeIdx < 0 });
    process.exit(1);
  }
  const dir = writeIdx >= 0 ? args[writeIdx + 1] : undefined;
  if (dir !== undefined) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'plan.json'), `${JSON.stringify({ ...spec, order: res.order }, null, 2)}\n`, { flag: 'wx' });
  }
  out({ ok: true, order: res.order, dry_run: dir === undefined, written: dir ?? null });
}

function cmdCheckBase(): void {
  const porcelain = execFileSync('git', ['-C', ROOT, 'status', '--porcelain'], { encoding: 'utf8' });
  const dirty = dirtyEntries(porcelain);
  out({ clean: dirty.length === 0, dirty });
  if (dirty.length > 0) process.exit(1);
}

function cmdEvent(args: string[]): void {
  const [ledger, evFile] = args;
  if (!ledger || !evFile) fail('uso: event <ledger.jsonl> <event.json> [--budget <decimal>]');
  const b = args.indexOf('--budget');
  const budget = b >= 0 ? (args[b + 1] ?? '') : null;
  if (budget !== null && !/^\d+(\.\d{1,6})?$/.test(budget)) fail('--budget debe ser decimal no negativo');
  const res = appendEvent(ledger, readJson(evFile), budget);
  if (!res.ok) {
    out({ appended: false, errors: res.errors });
    process.exit(1);
  }
  out({ appended: true });
}

function cmdReport(args: string[]): void {
  const ledger = args[0];
  if (!ledger) fail('uso: report <ledger.jsonl> [--budget <decimal>] [--fixture]');
  const b = args.indexOf('--budget');
  const budget = b >= 0 ? (args[b + 1] ?? null) : null;
  const read = readLedger(ledger);
  const check = checkLedger(read.events);
  const { metrics, invalid } = computeMetrics(read.events, check.attempts, budget);
  const runId = read.events[0]?.run_id ?? null;
  const state: RunState | null = runId !== null ? (check.runStates[runId] ?? 'CREATED') : null;
  const errors = [...read.errors, ...invalid];
  const report = {
    source: args.includes('--fixture') ? 'fixture-sintetico' : 'evidencia-real',
    run_id: runId,
    state,
    open_attempts: check.open,
    errors,
    metrics,
  };
  out(report);
  if (errors.length > 0) process.exit(1);
}

async function cmdRedGreen(args: string[]): Promise<void> {
  const file = args[0];
  if (!file) fail('uso: redgreen <spec.json>');
  const spec = readJson(file) as RedGreenInput;
  const verdict = await redGreen(spec);
  out(verdict);
  if (verdict.verdict !== 'PASS') process.exit(1);
}

function cmdPrDraft(args: string[]): void {
  const file = args[0];
  if (!file) fail('uso: pr-draft <input.json>');
  const input = readJson(file) as Omit<PrDraftInput, 'artifacts' | 'artifact_hash'> & { artifact_paths: string[] };
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(input.run_id)) fail('run_id invalido');
  const artifacts: Artifact[] = [];
  for (const rel of input.artifact_paths) {
    const errs = checkPath(rel, OPTS);
    if (errs.length > 0) fail(errs.join('; '));
    artifacts.push({ path: rel, sha256: sha256Of(join(ROOT, rel)) });
  }
  const setHash = 'sha256:' + createHash('sha256').update(artifacts.map((a) => `${a.path}:${a.sha256}\n`).join('')).digest('hex');
  const md = renderPrDraft({ ...input, artifacts, artifact_hash: setHash });
  const dir = join(ROOT, '.artifacts', 'factory', input.run_id);
  mkdirSync(dir, { recursive: true });
  const target = join(dir, 'pr-draft.md');
  writeFileSync(target, md, { flag: 'w' });
  out({ written: target, artifact_hash: setHash, review: input.review ? (input.review as ReviewRecord).decision : null });
}

function cmdLicencias(): void {
  const dir = join(ROOT, 'docs', 'release');
  const sboms = loadSboms(dir);
  const actual = readFileSync(join(dir, 'LICENCIAS.md'), 'utf8');
  const errors = [...checkLicenses(sboms, actual), ...checkLicenciasSync(sboms, actual)];
  out({ ok: errors.length === 0, sboms: sboms.length, errors });
  if (errors.length > 0) process.exit(1);
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === undefined) {
    process.stderr.write('uso: factory <plan|check-base|event|report|redgreen|pr-draft|licencias> ...\n');
    process.exit(2);
  }
  // D03: solo se ejecutan acciones aprobadas; cualquier otra se rechaza sin efectos.
  const gate = checkActions([cmd], APPROVED_ACTIONS);
  if (!gate.ok) {
    process.stderr.write(`factory: ${gate.errors.join('; ')}\n`);
    process.exit(3);
  }
  switch (cmd) {
    case 'plan': return cmdPlan(rest);
    case 'check-base': return cmdCheckBase();
    case 'event': return cmdEvent(rest);
    case 'report': return cmdReport(rest);
    case 'redgreen': return await cmdRedGreen(rest);
    case 'pr-draft': return cmdPrDraft(rest);
    case 'licencias': return cmdLicencias();
    default: process.exit(3);
  }
}

await main();
