// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { Corral, Usage } from '@droverstatus/shared';

const usageFn = vi.fn<(hid: string) => Promise<Usage[]>>();
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), api: new Proxy({}, { get: (_t, k) => (k === 'usage' ? (hid: string) => usageFn(hid) : () => new Promise(() => {})) }) }));

const { CorralView } = await import('./components/CorralView');
const { NodeDetail } = await import('./components/NodeDetail');

const corral = (): Corral => ({
  hid: 'aaaaaaaa', session: 's', project: '/p', slug: 'x', closed: false, liveness: 'alive',
  drover: { status: { state: 'idle' } },
  agents: [{ id: 'a1', status: { state: 'busy' } }],
  tasks: [], stories: [], messages: [], messages_total: 0, messages_offset: 0, inbox: [], reports: [], report_meta: {}, docs: [],
});
const u = (agent: string, state: Usage['state'], input: number, output: number, requests = 1): Usage => ({ agent, state, input, cache_write: 1000, cache_read: 2000, output, requests });
const noop = () => {};
const view = () => <CorralView corral={corral()} tab="overview" onTab={noop} onOpenAgent={noop} onClose={noop} onError={noop} />;

afterEach(() => {
  cleanup();
  usageFn.mockReset();
});

describe('usage in the UI', () => {
  it('CorralView: drover, per-agent, total and gone agents (gone only when not live)', async () => {
    usageFn.mockResolvedValue([u('drover', 'live', 100, 10), u('a1', 'live', 200, 20), u('old', 'closed', 300, 30), u('racing', 'live', 5, 5)]);
    render(view());
    await waitFor(() => expect(screen.getByTestId('corral-usage')).toBeTruthy());
    expect(screen.getByTestId('drover-usage').textContent).toBe('3.1k in · 10 out');
    expect(screen.getByTestId('agent-usage-a1').textContent).toBe('3.2k in · 20 out');
    expect(screen.getByTestId('corral-usage').textContent).toContain('gone: old');
    expect(screen.getByTestId('gone-usage-old').textContent).toBe('3.3k in · 30 out');
    expect(screen.queryByTestId('gone-usage-racing')).toBeNull();
  });
  it('CorralView: a failed request shows "unavailable", not an empty usage', async () => {
    usageFn.mockRejectedValue(new Error('drover.sh exited 1'));
    render(view());
    await waitFor(() => expect(screen.getByTestId('usage-error')).toBeTruthy());
    expect(screen.getByTestId('agent-usage-a1').textContent).toBe('-');
    expect(screen.queryByTestId('corral-usage')).toBeNull();
  });
  it('NodeDetail (agent): breakdown with in/out/cache and requests', async () => {
    usageFn.mockResolvedValue([u('a1', 'live', 500, 2345, 9)]);
    render(<NodeDetail corral={corral()} node={{ kind: 'agent', id: 'a1' }} tab="overview" onTab={noop} onError={noop} />);
    await waitFor(() => expect(screen.getByTestId('usage-detail')).toBeTruthy());
    const t = (id: string) => screen.getByTestId(id).textContent;
    expect([t('usage-in'), t('usage-input'), t('usage-cache-write'), t('usage-cache-read'), t('usage-out'), t('usage-requests')].map((s) => s?.split(' ')[0])).toEqual(['3.5k', '500', '1,000', '2,000', '2,345', '9']);
  });
  it('NodeDetail (drover) uses the drover entry; no entry and failure are told apart', async () => {
    usageFn.mockResolvedValue([u('drover', 'live', 50, 7, 3)]);
    const { unmount } = render(<NodeDetail corral={corral()} node={{ kind: 'drover' }} tab="overview" onTab={noop} onError={noop} />);
    await waitFor(() => expect(screen.getByTestId('usage-out').textContent).toBe('7'));
    unmount();
    usageFn.mockResolvedValue([]);
    const r2 = render(<NodeDetail corral={corral()} node={{ kind: 'agent', id: 'a1' }} tab="overview" onTab={noop} onError={noop} />);
    await waitFor(() => expect(screen.getByTestId('usage-none')).toBeTruthy());
    r2.unmount();
    usageFn.mockRejectedValue(new Error('x'));
    render(<NodeDetail corral={corral()} node={{ kind: 'agent', id: 'a1' }} tab="overview" onTab={noop} onError={noop} />);
    await waitFor(() => expect(screen.getByTestId('usage-error')).toBeTruthy());
  });
});
