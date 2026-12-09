// SPDX-License-Identifier: GPL-3.0-only
import type { Corral, Usage } from '@droverstatus/shared';
import { isStuck, relTime, stateSince } from '../util';
import { Icon, StateIcon } from './Icon';

/** 1234 → 1.2k, 1234567 → 1.2M */
export const tokens = (n: number) => (n >= 1e6 ? `${Math.floor(n / 1e5) / 10}M` : n >= 1e3 ? `${Math.floor(n / 1e2) / 10}k` : String(n));
const usageTitle = (u: Usage) =>
  `input ${u.input} · cache writes ${u.cache_write} · cache reads ${u.cache_read} · output ${u.output} · ${u.requests} requests`;
/** input read by the model (uncached + cache writes + cache reads) / output */
export function UsageCell({ u, testId }: { u?: Usage; testId: string }) {
  if (!u) return <span data-testid={testId} className="empty-note">-</span>;
  return <span data-testid={testId} className="mono" title={usageTitle(u)}>{tokens(u.input + u.cache_write + u.cache_read)} in · {tokens(u.output)} out</span>;
}

export function AgentTable(p: { corral: Corral; usage?: Usage[]; onScreen: (id: string) => void; onKill: (id: string) => void }) {
  const { agents } = p.corral;
  const use = (id: string) => p.usage?.find((u) => u.agent === id);
  return (
    <div className="table-responsive">
      <table data-testid="agent-table" className="table dense">
        <thead>
          <tr><th>id</th><th>model</th><th>tab/pane</th><th>state</th><th>since</th><th>tokens</th><th>purpose</th><th /></tr>
        </thead>
        <tbody>
          {agents.map((a) => (
            <tr key={a.id} data-testid={`agent-row-${a.id}`} className={`state-${a.status.state}`}>
              <td className="mono">{a.id}</td>
              <td>{a.model}</td>
              <td className="mono">{a.tab_name}{a.pane_id ? `/${a.pane_id}` : ''}</td>
              <td data-testid={`agent-state-${a.id}`}><StateIcon state={a.status.state} />{a.status.state}</td>
              <td className="mono">{relTime(stateSince(a.status))}{!p.corral.closed && p.corral.liveness !== 'dead' && isStuck(a.status) && <span data-testid={`agent-stuck-${a.id}`} className="pill pill-blocked" title="busy for a long time">stuck?</span>}</td>
              <td><UsageCell u={use(a.id)} testId={`agent-usage-${a.id}`} /></td>
              <td>{a.purpose}</td>
              <td className="nowrap">
                <button className="btn btn-sm btn-outline theme-primary" data-testid={`agent-screen-${a.id}`} onClick={() => p.onScreen(a.id)}><Icon n="term" /> Screen</button>{' '}
                <button className="btn btn-sm btn-outline theme-danger" data-testid={`agent-kill-${a.id}`} onClick={() => p.onKill(a.id)}><Icon n="x" /> Kill</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
