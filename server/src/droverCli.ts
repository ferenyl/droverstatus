// SPDX-License-Identifier: GPL-3.0-only
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Usage, Worktree } from '@droverstatus/shared';

export interface CliResult {
  ok: boolean;
  code: number;
  stdout: string;
  stderr: string;
}

// passed to detached runs; everything else comes from the user manager
const FORWARD_ENV = ['PATH', 'DROVER_ROOT', 'CLAUDE_CONFIG_DIR'];

export class DroverCli {
  /**
   * detached: run mutations as a transient service of the systemd user manager, in their own scope, so corrals
   * share no process tree, cgroup, sandbox or environment with droverstatus and survive it being stopped or removed
   */
  constructor(private bin: string, private timeoutMs = 30_000, private detached = false) {}

  /** cwd: drover.sh records it (new: the drover's working dir) */
  run(args: string[], timeout = this.timeoutMs, detach = false, cwd?: string): Promise<CliResult> {
    const [file, argv] =
      detach && this.detached
        ? ['systemd-run', ['--user', '--pipe', '--wait', '--quiet', '--collect', ...(cwd ? [`--working-directory=${cwd}`] : []), ...FORWARD_ENV.filter((k) => process.env[k] !== undefined).flatMap((k) => ['-E', k]), 'systemd-run', '--user', '--scope', '--quiet', '--collect', this.bin, ...args]]
        : [this.bin, args];
    return new Promise((resolve) => {
      execFile(file, argv, { timeout, maxBuffer: 4 << 20, cwd }, (err, stdout, stderr) => {
        const e = err as (NodeJS.ErrnoException & { code?: number | string; killed?: boolean }) | null;
        const code = !e ? 0 : typeof e.code === 'number' ? e.code : 1;
        const extra = !e || typeof e.code === 'number' ? '' : e.killed ? 'timeout' : `${e.code ?? 'error'}: ${e.message}`;
        resolve({ ok: !e, code, stdout, stderr: [stderr, extra].filter(Boolean).join('\n') });
      });
    });
  }

  async newDrover(slug: string, dir: string, brief: string): Promise<CliResult & { hid?: string }> {
    const tmp = await mkdtemp(join(tmpdir(), 'droverstatus-'));
    try {
      const file = join(tmp, 'brief.md');
      await writeFile(file, brief);
      const r = await this.run(['new', slug, dir, '--brief', file], 120_000, true, dir);
      return { ...r, hid: /^HID=([0-9a-f]{8})$/m.exec(r.stdout)?.[1] };
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  }

  close(hid: string, worktrees?: 'remove' | 'keep') {
    const flag = worktrees === 'remove' ? ['--remove-worktrees'] : worktrees === 'keep' ? ['--keep-worktrees'] : [];
    // close waits up to 60s for the session to shut down
    return this.run(['close', hid, ...flag], 90_000, true);
  }

  kill(hid: string, id: string, reason?: string) {
    return this.run(['kill', hid, '--force', id, ...(reason ? ['--reason', reason] : [])], undefined, true);
  }

  model(hid: string, id: string, model: string) {
    // waits for the agent to go idle before typing /model
    return this.run(['model', hid, '--force', id, model], 120_000, true);
  }

  perm(hid: string, id: string, mode: string) {
    return this.run(['perm', hid, '--force', id, mode], 120_000, true);
  }

  purpose(hid: string, id: string, text: string) {
    return this.run(['purpose', hid, '--force', id, text], 120_000, true);
  }

  /** the user clicked it: that is the yes --yes stands for */
  prlink(hid: string, id: string) {
    return this.run(['prlink', hid, '--force', id, '--yes'], 120_000, true);
  }

  approve(hid: string, tid: string, scope: string) {
    return this.run(['approve', hid, '--force', tid, scope], undefined, true);
  }

  dispatch(hid: string, tid: string, agent?: string, fresh = false) {
    return this.run(['dispatch', hid, '--force', tid, ...(agent ? [agent] : []), ...(fresh ? ['--fresh'] : [])], 120_000, true);
  }

  /** name: built-in/custom flow or `ask` (clears); tracker: steps, [] = none, undefined = keep */
  flow(hid: string, name?: string, tracker?: string[], story?: string) {
    return this.run(['flow', hid, '--force', ...(name ? [name] : []), ...(tracker ? [`tracker=${tracker.join(',') || '-'}`] : []), ...(story ? ['--story', story] : [])], 120_000, true);
  }

  send(hid: string, msg: string, to = 'drover') {
    return this.run(['send', hid, to, 'droverstatusui', msg], undefined, true);
  }

  flush(hid: string, id: string) {
    return this.run(['flush', hid, '--force', id], undefined, true);
  }

  worktrees(hid: string) {
    return this.run(['worktrees', hid], 30_000);
  }

  /** reads every agent's transcript: callers should cache it */
  usage(hid: string) {
    return this.run(['usage', hid, '--json'], 30_000);
  }

  revive(hid: string) {
    return this.run(['revive', hid], 120_000, true);
  }

  read(hid: string, id: string, lines = 40) {
    return this.run(['read', hid, id, String(lines)], 10_000);
  }
}

const USAGE_STATES: readonly string[] = ['live', 'killed', 'closed', 'cleared'];
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);

/**
 * usage --json prints one array; an older drover.sh prints a table instead, which gives [].
 * Numbers missing or not numeric count as 0; one agent id can appear several times (live + cleared transcripts): summed per agent.
 */
export function parseUsage(out: string): Usage[] {
  let v: unknown;
  try {
    v = JSON.parse(out);
  } catch {
    return [];
  }
  if (!Array.isArray(v)) return [];
  const by = new Map<string, Usage>();
  for (const e of v) {
    if (!e || typeof e !== 'object' || typeof (e as Usage).agent !== 'string') continue;
    const r = e as Record<string, unknown>;
    const state = (USAGE_STATES.includes(r.state as string) ? r.state : 'closed') as Usage['state'];
    const cur = by.get(r.agent as string);
    if (!cur) {
      by.set(r.agent as string, { agent: r.agent as string, state, input: num(r.input), cache_write: num(r.cache_write), cache_read: num(r.cache_read), output: num(r.output), requests: num(r.requests) });
      continue;
    }
    cur.input += num(r.input);
    cur.cache_write += num(r.cache_write);
    cur.cache_read += num(r.cache_read);
    cur.output += num(r.output);
    cur.requests += num(r.requests);
    if (state === 'live') cur.state = 'live';
  }
  return [...by.values()];
}

/** close exit 4 prints "<path> <branch> <dirty|clean>" lines (branch is empty for a detached HEAD) */
export function parseWorktrees(out: string): Worktree[] {
  return out
    .split('\n')
    .map((l) => /^(.+?) (\S*) (dirty|clean)$/.exec(l.trim()))
    .filter((m): m is RegExpExecArray => !!m)
    .map(([, path, branch, st]) => ({ path, branch, dirty: st === 'dirty' }));
}
