import { useEffect, useRef, useState } from 'react';
import { auth } from '../../lib/firebase';
import {
  ensureAdSenseScript,
  fetchAdAudience,
  fetchGoogleAdsConfig,
  isSafeWebAdPath,
  recordWebVisit,
  shouldAllowWebVignette,
  type GoogleAdSlotKey,
} from '../../lib/googleAdsClient';

/**
 * Safe-surface Google AdSense display slot.
 * Renders null (zero height, zero script load) when unconfigured, disabled, on a NO-ad route,
 * or for any account with an active hosting plan.
 */
export function GoogleAdSlot({ slotKey, className = '' }: { slotKey: GoogleAdSlotKey; className?: string }) {
  const [unit, setUnit] = useState<{ client: string; slot: string } | null>(null);
  const pushed = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !isSafeWebAdPath(window.location.pathname)) return;
    let cancelled = false;
    (async () => {
      const cfg = await fetchGoogleAdsConfig();
      const slot = cfg?.enabled && cfg.adsenseClientId ? cfg.slots[slotKey] : null;
      if (!cfg?.adsenseClientId || !slot || cancelled) return;
      try {
        await Promise.race([auth.authStateReady(), new Promise((r) => setTimeout(r, 4000))]);
        const token = auth.currentUser ? await auth.currentUser.getIdToken() : null;
        if (auth.currentUser && !token) return;
        const audience = await fetchAdAudience(token);
        if (audience !== 'ads' || cancelled) return;
        const visits = recordWebVisit();
        ensureAdSenseScript(cfg.adsenseClientId, shouldAllowWebVignette(visits, cfg.vignetteAfterVisits));
        setUnit({ client: cfg.adsenseClientId, slot });
      } catch {
        /* fail-closed: draw nothing */
      }
    })();
    return () => { cancelled = true; };
  }, [slotKey]);

  useEffect(() => {
    if (!unit || pushed.current) return;
    pushed.current = true;
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      w.adsbygoogle = w.adsbygoogle || [];
      w.adsbygoogle.push({});
    } catch { /* ignore */ }
  }, [unit]);

  if (!unit) return null;
  return (
    <aside aria-label="Advertisement" className={`w-full max-w-xl mx-auto ${className}`}>
      <div className="text-[9px] font-bold uppercase tracking-wider text-muted mb-1">Advertisement</div>
      <ins
        className="adsbygoogle block"
        data-ad-client={unit.client}
        data-ad-slot={unit.slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
