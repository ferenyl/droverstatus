// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import { parseUsage } from './droverCli.js';

describe('parseUsage', () => {
  it('reads the --json array and drops entries without an agent', () => {
    expect(parseUsage('[{"agent":"a","state":"live","input":1,"cache_write":0,"cache_read":0,"output":1,"requests":1},{"x":1},null]')).toHaveLength(1);
  });
  it('gives [] for an older drover.sh table or garbage', () => {
    expect(parseUsage('agent  input  cache_write\ndev 1 2')).toEqual([]);
    expect(parseUsage('{"agent":"a"}')).toEqual([]);
  });
  it('sums duplicate agent ids (live + cleared) into one entry; live wins the state', () => {
    const r = parseUsage('[{"agent":"a","state":"cleared","input":1,"cache_write":2,"cache_read":3,"output":4,"requests":5},{"agent":"a","state":"live","input":10,"cache_write":20,"cache_read":30,"output":40,"requests":50},{"agent":"b","state":"closed","input":1,"cache_write":1,"cache_read":1,"output":1,"requests":1}]');
    expect(r).toEqual([
      { agent: 'a', state: 'live', input: 11, cache_write: 22, cache_read: 33, output: 44, requests: 55 },
      { agent: 'b', state: 'closed', input: 1, cache_write: 1, cache_read: 1, output: 1, requests: 1 },
    ]);
  });
  it('coerces missing, null, string, negative or NaN numbers to 0 and unknown states to closed', () => {
    expect(parseUsage('[{"agent":"a","input":"5","cache_write":null,"cache_read":-3,"output":1e999,"state":"weird"}]')).toEqual([
      { agent: 'a', state: 'closed', input: 0, cache_write: 0, cache_read: 0, output: 0, requests: 0 },
    ]);
  });
});
