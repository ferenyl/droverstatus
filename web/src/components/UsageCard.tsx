// SPDX-License-Identifier: GPL-3.0-only
import type { Usage } from '@droverstatus/shared';
import { Icon } from './Icon';
import { tokens } from './AgentTable';

const n = (x: number) => x.toLocaleString('en-US');

/** tokens of one agent (or 'drover') in its overview: in/out with the cache breakdown and the request count */
export function UsageCard({ usage, error, id }: { usage?: Usage[]; error?: string; id: string }) {
  const u = usage?.find((x) => x.agent === id);
  return (
    <section className="card-x" data-testid="usage-card">
      <h3><Icon n="overview" /> Tokens</h3>
      {error ? (
        <p data-testid="usage-error" className="empty-note p" title={error}>Usage unavailable (needs a drover.sh with `usage --json`)</p>
      ) : !u ? (
        <p data-testid="usage-none" className="empty-note p">{usage ? 'No usage recorded' : 'Loading…'}</p>
      ) : (
        <dl className="kv mono" data-testid="usage-detail">
          <dt>in</dt><dd data-testid="usage-in">{tokens(u.input + u.cache_write + u.cache_read)} <span className="empty-note">(uncached + cache writes + cache reads)</span></dd>
          <dt>uncached input</dt><dd data-testid="usage-input">{n(u.input)}</dd>
          <dt>cache writes</dt><dd data-testid="usage-cache-write">{n(u.cache_write)}</dd>
          <dt>cache reads</dt><dd data-testid="usage-cache-read">{n(u.cache_read)}</dd>
          <dt>out</dt><dd data-testid="usage-out">{n(u.output)}</dd>
          <dt>requests</dt><dd data-testid="usage-requests">{n(u.requests)}</dd>
        </dl>
      )}
    </section>
  );
}
