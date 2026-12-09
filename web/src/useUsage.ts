// SPDX-License-Identifier: GPL-3.0-only
import { useEffect, useState } from 'react';
import type { Usage } from '@droverstatus/shared';
import { api } from './api';
import { errMsg } from './util';

/** usage reads every transcript: the server caches it for 30 s, so poll no faster. error: the last request failed (usage is then unknown, not zero) */
export function useUsage(hid: string, enabled: boolean): { usage?: Usage[]; error?: string } {
  const [st, setSt] = useState<{ usage?: Usage[]; error?: string }>({});
  useEffect(() => {
    setSt({});
    if (!enabled) return;
    let on = true;
    const load = () =>
      api.usage(hid).then(
        (u) => on && setSt({ usage: Array.isArray(u) ? u : undefined }),
        (e) => on && setSt({ error: errMsg(e) }),
      );
    void load();
    const t = setInterval(load, 30_000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [hid, enabled]);
  return st;
}
