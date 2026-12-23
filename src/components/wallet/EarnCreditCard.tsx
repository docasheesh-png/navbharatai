import { useCallback, useEffect, useState } from 'react';
import { PlayCircle } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { fetchGoogleAdsConfig } from '../../lib/googleAdsClient';
import { initGoogleConsentDefaults } from '../../lib/consent';
import { authedHeaders } from '../../lib/authHeaders';
import { isNativeApp, nativePlatformName } from '../../lib/mobileNative';

interface RewardedStatus {
  enabled: boolean;
  phoneVerified: boolean;
  viewsTowardNext: number;
  viewsRequired: number;
  availableCredits: number;
  nextExpiryMs: number | null;
  viewsToday: number;
  dailyViewCap: number;
}

interface ActiveRewardedHandlers {
  slot: unknown;
  onGranted: () => void;
  onClosed: () => void;
}

let gptListenersBound = false;
let activeRewarded: ActiveRewardedHandlers | null = null;

function bindGptRewardedListenersOnce(googletag: any): void {
  if (gptListenersBound) return;
  gptListenersBound = true;
  const pubads = googletag.pubads();
  pubads.addEventListener('rewardedSlotReady', (evt: any) => {
    if (activeRewarded && evt.slot === activeRewarded.slot) {
      evt.makeRewardedVisible();
    }
  });
  pubads.addEventListener('rewardedSlotGranted', (evt: any) => {
    if (activeRewarded && evt.slot === activeRewarded.slot) {
      activeRewarded.onGranted();
    }
  });
  pubads.addEventListener('rewardedSlotClosed', (evt: any) => {
    if (activeRewarded && evt.slot === activeRewarded.slot) {
      const done = activeRewarded;
      activeRewarded = null;
      googletag.destroySlots([done.slot]);
      done.onClosed();
    }
  });
}

/**
 * Wallet "Earn credit" card (Option B): watch 20 rewarded ads = 1 free small new app build.
 * - On web: uses Google Ad Manager (GPT) rewarded ads (inert until GAM_NETWORK_CODE + GAM_REWARDED_AD_UNIT_PATH).
 * - On phone app: uses AdMob rewarded ads with SSV (inert until ADMOB_*_REWARDED_ID).
 * - Both feed the same /api/ads/rewarded/ssv ledger. Hosting-plan users may still opt in; OTP required.
 */
export function EarnCreditCard() {
  const [webUnitPath, setWebUnitPath] = useState<string | null>(null);
  const [nativeUnitId, setNativeUnitId] = useState<string | null>(null);
  const [status, setStatus] = useState<RewardedStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const headers = await authedHeaders();
      const r = await fetch('/api/ads/rewarded/status', { headers });
      if (r.ok) setStatus((await r.json()) as RewardedStatus);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cfg = await fetchGoogleAdsConfig();
      if (!cfg?.enabled || cancelled) return;
      if (isNativeApp()) {
        const admob = cfg.admob;
        if (!admob?.enabled) return;
        const platform = nativePlatformName();
        const unit = platform === 'android' ? admob.androidRewardedId : platform === 'ios' ? admob.iosRewardedId : null;
        if (!unit || cancelled) return;
        setNativeUnitId(unit);
        await loadStatus();
        return;
      }
      if (!cfg.gamNetworkCode || !cfg.gamRewardedUnitPath) return;
      setWebUnitPath(cfg.gamRewardedUnitPath);
      await loadStatus();
    })();
    return () => { cancelled = true; };
  }, [loadStatus]);

  const watchAd = useCallback(async () => {
    if ((!webUnitPath && !nativeUnitId) || busy || !status?.phoneVerified || status.viewsToday >= status.dailyViewCap) return;
    setBusy(true);
    setNote(null);

    if (nativeUnitId && isNativeApp()) {
      try {
        const uid = auth.currentUser?.uid;
        if (!uid) { setNote('Please sign in to earn build credits.'); setBusy(false); return; }
        const { showNativeRewardedAd } = await import('../../lib/admobNative');
        await showNativeRewardedAd({ adUnitId: nativeUnitId, userId: uid });
        setNote('Ad completed! Your progress updates once Google verifies the view.');
        void loadStatus();
      } catch {
        setNote('Rewarded ad could not open right now. Please try again later.');
      } finally {
        setBusy(false);
      }
      return;
    }

    try {
      initGoogleConsentDefaults();
      const w = window as unknown as { googletag?: any };
      if (!document.querySelector('script[src*="securepubads.g.doubleclick.net"]')) {
        await new Promise<void>((res, rej) => {
          const s = document.createElement('script');
          s.async = true;
          s.src = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js';
          s.onload = () => res();
          s.onerror = () => rej(new Error('Could not load rewarded ad script.'));
          document.head.appendChild(s);
        });
      }
      w.googletag = w.googletag || { cmd: [] };
      w.googletag.cmd.push(() => {
        bindGptRewardedListenersOnce(w.googletag);
        const slot = w.googletag.defineOutOfPageSlot(webUnitPath, w.googletag.enums.OutOfPageFormat.REWARDED);
        if (!slot) { setNote('Rewarded ad is not available right now.'); setBusy(false); return; }
        if (auth.currentUser?.uid) slot.setTargeting('uid', auth.currentUser.uid);
        activeRewarded = {
          slot,
          onGranted: () => {
            setNote('Ad completed! Your progress updates once Google verifies the view.');
            void loadStatus();
          },
          onClosed: () => setBusy(false),
        };
        slot.addService(w.googletag.pubads());
        w.googletag.enableServices();
        w.googletag.display(slot);
      });
    } catch {
      activeRewarded = null;
      setNote('Rewarded ad could not open right now. Please try again later.');
      setBusy(false);
    }
  }, [webUnitPath, nativeUnitId, busy, status, loadStatus]);

  if ((!webUnitPath && !nativeUnitId) || !status || !status.enabled) return null;

  const dailyLimitReached = status.viewsToday >= status.dailyViewCap;
  const disabled = busy || !status.phoneVerified || dailyLimitReached;

  return (
    <div className="rounded-2xl border border-line bg-card p-3.5 space-y-2" data-testid="earn-credit-card">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">Earn free build credit</p>
          <p className="text-xs text-muted">
            {status.viewsTowardNext}/{status.viewsRequired} ads watched · {status.availableCredits} credit{status.availableCredits === 1 ? '' : 's'} ready
          </p>
        </div>
        <button
          type="button"
          onClick={watchAd}
          disabled={disabled}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-on-accent hover:opacity-90 disabled:opacity-50"
        >
          <PlayCircle className="h-4 w-4" aria-hidden />
          {busy ? 'Opening…' : 'Earn credit'}
        </button>
      </div>
      <p className="text-[11px] text-muted">
        Watch {status.viewsRequired} short ads = 1 free small new app build (expires in 30 days, non-transferable, not cash; edits bill wallet).
      </p>
      {!status.phoneVerified && (
        <p className="text-xs font-semibold text-warn">
          Verify your mobile number (OTP) in Account to earn free build credits.
        </p>
      )}
      {status.phoneVerified && dailyLimitReached && (
        <p className="text-xs font-semibold text-muted">
          Daily limit reached ({status.viewsToday}/{status.dailyViewCap}). Come back tomorrow!
        </p>
      )}
      {note && <p className="text-xs font-semibold text-accent-text">{note}</p>}
    </div>
  );
}
