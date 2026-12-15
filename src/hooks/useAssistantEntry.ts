import { useEffect, useRef } from 'react';
import { PROFESSIONAL_CHATS } from '../components/professionals/professionalConfigs';
import { readAssistantRequest, withoutAssistantRequest } from '../lib/assistantEntry';
import type { ViewType } from '../types';

const KNOWN: ReadonlySet<string> = new Set(Object.keys(PROFESSIONAL_CHATS));

/**
 * If this visit came from a public assistant page, open that assistant once. It goes through
 * `toggleTab`, the one path every tab-open takes, so the medical and held-back gates apply here too.
 */
export function useAssistantEntry(opts: {
  loadingUser: boolean;
  toggleTab: (view: ViewType) => boolean;
}): void {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || opts.loadingUser) return;
    if (typeof window === 'undefined') return;
    const id = readAssistantRequest(window.location.search, KNOWN);
    if (!id) return;
    done.current = true;
    window.history.replaceState(null, '', withoutAssistantRequest(window.location.href));
    opts.toggleTab(id as ViewType);
  }, [opts.loadingUser, opts.toggleTab]);
}
