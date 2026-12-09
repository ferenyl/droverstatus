// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { Corral } from '@droverstatus/shared';
import { AgentTable, tokens } from './components/AgentTable';
import { applyEvent } from './useCorrals';

const corral = (hid: string): Corral => ({
  hid, session: 's', project: '/p', slug: 'x', closed: false, liveness: 'alive',
  drover: { status: { state: 'idle' } },
  agents: [{ id: 'a1', status: { state: 'blocked' } }],
  tasks: [], stories: [], messages: [], messages_total: 0, messages_offset: 0, inbox: [], reports: [], report_meta: {}, docs: [],
});

describe('web', () => {
  it('applies events', () => {
    let m = applyEvent(new Map(), { type: 'snapshot', corrals: [corral('aaaaaaaa')] });
    m = applyEvent(m, { type: 'corral-updated', hid: 'bbbbbbbb', corral: corral('bbbbbbbb') });
    m = applyEvent(m, { type: 'corral-removed', hid: 'aaaaaaaa' });
    expect([...m.keys()]).toEqual(['bbbbbbbb']);
  });
  it('shows agent state', () => {
    render(<AgentTable corral={corral('aaaaaaaa')} onScreen={() => {}} onKill={() => {}} />);
    expect(screen.getByTestId('agent-state-a1').textContent).toBe('blocked');
  });
  it('shows agent usage: input read (uncached + cache writes + cache reads) and output, - without data', () => {
    const { container, rerender } = render(<AgentTable corral={corral('aaaaaaaa')} onScreen={() => {}} onKill={() => {}} />);
    const cell = () => within(container).getByTestId('agent-usage-a1');
    expect(cell().textContent).toBe('-');
    rerender(<AgentTable corral={corral('aaaaaaaa')} usage={[{ agent: 'a1', state: 'live', input: 500, cache_write: 1500, cache_read: 1_200_000, output: 2345, requests: 9 }]} onScreen={() => {}} onKill={() => {}} />);
    expect(cell().textContent).toBe('1.2M in · 2.3k out');
    expect(cell().getAttribute('title')).toContain('9 requests');
  });
  it('formats token counts', () => {
    expect([tokens(999), tokens(1000), tokens(12_345), tokens(2_500_000)]).toEqual(['999', '1k', '12.3k', '2.5M']);
  });
});
