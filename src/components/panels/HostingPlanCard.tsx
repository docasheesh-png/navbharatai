/**
 * Plans card in the wallet (admin 2026-08-06: "wallet me sara hisab hona chahiye — hosting plan,
 * db plan, coding pay and use"). ONE card, three honest lines:
 *   • Hosting — TWO tiers since 2026-09-10 ("do tier banao"), RE-PRICED 2026-09-13 with the move to
 *     Cloud Run: Starter ₹299 and Growth ₹599 (they were ₹149 / ₹499 for STATIC hosting; the price
 *     now buys 10 and 30 apps that can run a REAL SERVER). Each removes the "Made with NavBharatAI"
 *     badge and unlocks the user's own domain. Bought from the SAME wallet balance; renewal too.
 *     ⚠️ NEITHER BUNDLES WALLET CREDIT any more (admin: "no free credit") — Growth's ₹150/month is
 *     gone, and `bundledCreditInr` is 0 on both. Every figure this card RENDERS comes from
 *     `HOSTING_TIERS`, so it followed the re-price on its own; only this comment had to be told.
 *   • Database — your own database stays free. A small database and API from us is a separate
 *     Publish purchase, charged only after it exists. It is not included in the plan price.
 *   • Coding — pay-per-use from the wallet (already live; shown here so the full account story
 *     reads in one place).
 *
 * 🔒 THE AGREEMENT TICK IS A REAL GATE, not a formality (admin: "yeh bat clear likhi ho jab user
 * 149₹ ka purchage kare, agreement type aa jaye, 'ok' tick karne ko aye"). The terms are rendered
 * from the SAME catalogue the server bills from, so the screen cannot quote a limit the meter does
 * not enforce — and the server refuses a purchase without the tick anyway, so a disabled button is
 * the courtesy, never the enforcement.
 *
 * Self-contained on purpose: it talks to the ownership-checked wallet routes directly instead of
 * threading five more props through App.tsx. Every state shown is the server's real answer —
 * nothing here invents an "active" it did not read back. The catalogue it renders comes from the
 * STATUS RESPONSE, not from an import, so a price change on the server reaches the screen without
 * a new frontend build.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { Globe, Database, Cpu, BadgeCheck, RefreshCw, Check , ChevronDown} from 'lucide-react';
import { authHeaders } from '../../lib/authedFetch';
import { HOSTING_TIERS, hostingAgreementTerms, type HostingTier, HOSTING_OVERAGE_INR_PER_GB, FREE_PUBLISHED_APPS } from '../../lib/hostingTiers';
import { unlockHeaders } from '../../lib/appLock';
import { useRechargeClosed, RECHARGE_CLOSED_NOTE } from '../../lib/rechargeClosed';

interface PlanStatus {
  enabled: boolean;
  active: boolean;
  plan: { id: string; purchasedAt: string; expiresAt: string; autoRenew: boolean } | null;
  priceInr: number;
  days: number;
  tiers?: HostingTier[];
  tier?: HostingTier | null;
  renewalPriceInr?: number;
  overageInrPerGb?: number;
}

export function HostingPlanCard({ userId, onWalletChanged, onToast }: {
  userId: string;
  /** Purchase debits the wallet — the parent refreshes its balance display through this. */
  onWalletChanged: () => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  const [status, setStatus] = useState<PlanStatus | null>(null);
  /** Recharges closed (owner 2026-11-29): no new plan, no switching renewal back on. */
  const rechargeClosed = useRechargeClosed();
  const [busy, setBusy] = useState(false);
  /** The tier whose terms are open for review. null = no purchase in progress. */
  const [reviewing, setReviewing] = useState<HostingTier | null>(null);
  const [agreed, setAgreed] = useState(false);
  /**
   * Auto-renew, chosen BEFORE paying (admin 2026-09-13: "renew ka tick bhi dikhao jab koi purchase kare").
   *
   * It existed only AFTER the purchase, as a toggle on the plan card — so the first time a buyer
   * learned their plan renews by itself was on the screen they landed on afterwards, or a month later
   * when it renewed. Defaulted ON because that is what the terms above already say happens; the point
   * is that it is now VISIBLE and changeable at the moment of paying, not hidden until after.
   */
  const [autoRenew, setAutoRenew] = useState(true);
  // WEB HOSTING IS ONE BUTTON (admin 2026-09-13: "ek button banao, web hosting naam ka, uske andar
  // free, starter and growth 3 plan rakhoge"). Collapsed by default so the wallet screen opens as a
  // short list rather than two full price tables — the button itself names the active plan, so a
  // paying user can see where they stand without opening it.
  const [hostingOpen, setHostingOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/wallet/${userId}/hosting-plan`, { headers: await authHeaders() });
      if (res.ok) setStatus(await res.json());
    } catch { /* card simply stays in its loading state; the wallet screen itself is unaffected */ }
  }, [userId]);

  useEffect(() => { void load(); }, [load]);

  // DB-14: one request id per purchase intent. A repeat tap (or a retry after a lost response) re-sends the
  // SAME id, which the server treats as a replay. It is released 30 s after a success, so a deliberate
  // early renewal later is still a new purchase.
  const purchaseIntent = useRef<{ tierId: string; id: string } | null>(null);
  const purchase = async (tier: HostingTier) => {
    if (busy || !status || !agreed) return;
    if (!purchaseIntent.current || purchaseIntent.current.tierId !== tier.id) {
      purchaseIntent.current = { tierId: tier.id, id: `hp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}` };
    }
    const intent = purchaseIntent.current;
    setBusy(true);
    try {
      // 🔒 Carries the app-lock ticket when one is held. The server checks it (appLockEnforce.ts); this
      // only spares a user who has already entered their PIN from being asked again.
      const res = await fetch(`/api/wallet/${userId}/hosting-plan/purchase`, {
        method: 'POST',
        headers: { ...(await authHeaders()), ...(await unlockHeaders()), 'Content-Type': 'application/json' },
        body: JSON.stringify({ tierId: tier.id, agreedToTerms: true, autoRenew, requestId: intent.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data?.error || 'Could not complete the purchase.', res.status === 402 ? 'warning' : 'error');
        if (res.status < 500) purchaseIntent.current = null; // a refusal charged nothing; the next try is new
        return;
      }
      setTimeout(() => { if (purchaseIntent.current === intent) purchaseIntent.current = null; }, 30_000);
      // Every real part of the outcome is named — the credit returned for unused days and the
      // bundled credit are money that moved, and money that moved is money the user is told about.
      const extras = [
        data.creditedInr > 0 ? `₹${data.creditedInr.toFixed(2)} of unused days returned to your wallet` : '',
        data.bundledCreditInr > 0 ? `₹${data.bundledCreditInr} of build credit added` : '',
      ].filter(Boolean);
      onToast(
        `${tier.name} is active until ${new Date(data.plan.expiresAt).toLocaleDateString()}${extras.length ? ` — ${extras.join(', ')}.` : '.'}`,
        'success',
      );
      setReviewing(null);
      setAgreed(false);
      await load();
      onWalletChanged();
    } catch {
      onToast('Network error — nothing was charged.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openTerms = (tier: HostingTier) => {
    setReviewing((cur) => (cur?.id === tier.id ? null : tier));
    setAgreed(false); // re-opening always starts unticked — consent is per purchase, not sticky
    setAutoRenew(true);
  };

  const toggleAutoRenew = async () => {
    if (busy || !status?.plan) return;
    setBusy(true);
    try {
      const next = !(status.plan.autoRenew !== false);
      const res = await fetch(`/api/wallet/${userId}/hosting-plan/auto-renew`, {
        method: 'POST',
        // 🔒 The app-lock ticket, when one is held — see the purchase call above.
        headers: { ...(await authHeaders()), ...(await unlockHeaders()), 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoRenew: next }),
      });
      if (res.ok) { await load(); onToast(next ? 'Auto-renewal is on.' : 'Auto-renewal is off — the plan will simply end on its expiry date.', 'info'); }
      else {
        // A refusal was silent before: the switch simply snapped back with nothing said, which reads as a
        // broken toggle. It matters more now that the app lock can be the reason.
        const data = await res.json().catch(() => ({} as { error?: string }));
        onToast(data?.error || 'Could not change auto-renewal. Please try again.', 'error');
      }
    } catch { /* toggle stays as the server last confirmed it */ } finally { setBusy(false); }
  };

  if (!status?.enabled) return null; // plans off server-side ⇒ the card honestly does not exist

  const active = status.active && status.plan;
  // The catalogue comes from the server when it sends one, so a price or limit change reaches this
  // screen without a frontend deploy; the bundled import is the fallback for an older response.
  const tiers: HostingTier[] = Array.isArray(status.tiers) && status.tiers.length ? status.tiers : [...HOSTING_TIERS];

  return (
    <div className="bg-card border border-line rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-black text-ink uppercase tracking-widest">Plans — your whole account in one place</h3>
      </div>

      {/* Hosting — the active plan, or the tier picker */}
      <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 px-4 py-3 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <Globe className="w-4 h-4 text-accent-text shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-ink">
                Hosting{active && status.tier ? ` — ${status.tier.name}` : ''}
              </p>
              {active ? (
                <p className="text-[11px] text-success flex items-start gap-1 mt-0.5">
                  <BadgeCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Active until {new Date(status.plan!.expiresAt).toLocaleDateString()} — badge-free publishing,
                    {' '}{status.tier ? `${status.tier.domains} domain${status.tier.domains === 1 ? '' : 's'}` : 'your own domain'} and
                    {' '}{status.tier ? `${status.tier.includedFrontendGb} GB` : 'included'} of visitor traffic each month.
                    {typeof status.renewalPriceInr === 'number' ? ` Renews at ₹${status.renewalPriceInr}.` : ''}
                  </span>
                </p>
              ) : (
                <p className="text-[11px] text-muted mt-0.5">
                  Paid from your wallet — removes the "Made with NavBharatAI" badge and unlocks connecting your own domain. If a plan ever ends, your domain pauses (we remind you 5 days ahead) but your app stays live on its free NavBharatAI link — renewing reconnects the domain automatically.
                </p>
              )}
            </div>
          </div>
          {active && (status as any).trafficUsage && (status as any).trafficUsage.includedFrontendGb != null && (() => {
            const u = (status as any).trafficUsage as { frontendGb: number; includedFrontendGb: number; frontendGbBilled: number; frontendInrBilled: number };
            const pct = u.includedFrontendGb > 0 ? Math.min(100, Math.round((u.frontendGb / u.includedFrontendGb) * 100)) : 0;
            return (
              <p className="text-[11px] text-muted mt-0.5 w-full" data-testid="frontend-traffic-usage">
                Visitor traffic this period: {u.frontendGb} GB of {u.includedFrontendGb} GB ({pct}%).
                {u.frontendGbBilled > 0 ? ` Extra ${u.frontendGbBilled} GB charged at ₹20/GB (₹${u.frontendInrBilled}).` : ' Beyond the allowance: ₹20/GB.'}
              </p>
            );
          })()}
          {active && (
            <button
              onClick={toggleAutoRenew}
              disabled={busy || (rechargeClosed && status.plan!.autoRenew === false)}
              className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-line text-body hover:bg-raised disabled:opacity-50 flex items-center gap-1.5 shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              Auto-renew: {status.plan!.autoRenew !== false ? 'On' : 'Off'}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setHostingOpen((v) => !v)}
          aria-expanded={hostingOpen}
          className="w-full flex items-center justify-between gap-2 rounded-lg border border-line bg-raised px-3 py-2.5 text-left hover:border-indigo-500/40 transition-colors"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Globe className="w-3.5 h-3.5 text-accent-text shrink-0" />
            <span className="text-[11.5px] font-black text-ink uppercase tracking-wider">Web Hosting</span>
            <span className="text-[10px] text-muted font-semibold truncate">
              {active && status.tier ? `On ${status.tier.name}` : 'Free · Starter · Growth'}
            </span>
          </span>
          <ChevronDown className={`w-3.5 h-3.5 text-muted shrink-0 transition-transform ${hostingOpen ? 'rotate-180' : ''}`} />
        </button>

        {hostingOpen && (<>
        {/* FREE is listed beside the paid tiers because it is a real plan, not the absence of one —
            every account already has it, and a buyer comparing prices is owed the row they are
            leaving. Its numbers come from the same constant the server enforces. */}
        <div className="rounded-xl border border-line bg-raised px-3 py-3 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[12px] font-black text-ink">Free</p>
            <p className="text-[12px] font-black text-success font-mono">₹0<span className="text-[9px] text-muted font-bold">/always</span></p>
          </div>
          <p className="text-[10px] text-muted font-semibold">Publish and share — no card, no expiry.</p>
          <p className="text-[9px] font-black uppercase tracking-wider text-success">Included — no extra charge</p>
          <ul className="space-y-1">
            {[
              `Keep up to ${FREE_PUBLISHED_APPS} apps published`,
              'A permanent NavBharatAI link for each one',
              'Visitor counts for every published app',
            ].map((line) => (
              <li key={line} className="text-[10px] text-body flex items-start gap-1.5">
                <Check className="w-3 h-3 text-success shrink-0 mt-0.5" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <p className="text-[9.5px] text-muted leading-relaxed border-t border-line pt-2">
            Your site shows a small “Made with NavBharatAI” badge, and apps that need a server need a plan.
          </p>
        </div>

        {/* The paid tiers. Shown when there is no plan, and also while one is active so an upgrade is
            one tap away — the server refuses a downgrade mid-period and says why. */}
        <div className="grid gap-3 sm:grid-cols-2">
          {tiers.map((tier) => {
            const held = active && status.plan?.id === tier.id;
            const open = reviewing?.id === tier.id;
            return (
              <div
                key={tier.id}
                className={`rounded-xl border px-3 py-3 space-y-2 ${held ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-line bg-raised'}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[12px] font-black text-ink">{tier.name}</p>
                  <p className="text-[12px] font-black text-accent-text font-mono">₹{tier.priceInr}<span className="text-[9px] text-muted font-bold">/{tier.days}d</span></p>
                </div>
                <p className="text-[10px] text-muted font-semibold">{tier.tagline}</p>
                {/* THE HEADING IS THE FIX (admin 2026-09-13). The list was identical before and still
                    read as a price list; naming it as INCLUDED is what answers "₹149 bhi dega aur
                    wallet se bhi?" before the question is asked. */}
                <p className="text-[9px] font-black uppercase tracking-wider text-success">
                  Included — no extra charge
                </p>
                <ul className="space-y-1">
                  {tier.includes.map((line) => (
                    <li key={line} className="text-[10px] text-body flex items-start gap-1.5">
                      <Check className="w-3 h-3 text-success shrink-0 mt-0.5" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                {/* The one thing that can cost more, kept small and last — where an exception belongs.
                    Removing it would be dishonest; leading with it is what made the plan read as a
                    double charge. */}
                <p className="text-[9.5px] text-muted leading-relaxed border-t border-line pt-2">
                  Past {tier.includedFrontendGb} GB of visitor traffic — or {tier.includedBackendGb} GB on your
                  server apps — extra traffic is ₹{HOSTING_OVERAGE_INR_PER_GB}/GB. You see your usage before
                  anything extra is charged.
                </p>

                {held ? (
                  <p className="text-[10px] font-black uppercase tracking-wider text-success">Your current plan</p>
                ) : rechargeClosed ? (
                  <p className="text-[10px] font-bold text-muted" data-testid="recharge-closed-note">{RECHARGE_CLOSED_NOTE}</p>
                ) : (
                  <button
                    onClick={() => openTerms(tier)}
                    disabled={busy}
                    className="w-full px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider bg-indigo-600 hover:bg-indigo-700 text-on-accent disabled:opacity-50"
                  >
                    {open ? 'Close terms' : (active ? `Switch to ${tier.name} — ₹${tier.priceInr}` : `Choose ${tier.name} — ₹${tier.priceInr}`)}
                  </button>
                )}

                {/* THE AGREEMENT. Generated from the tier, so it can never quote a limit the meter
                    does not enforce. Buying is impossible until it is ticked — here for courtesy,
                    and on the server for real. */}
                {open && !rechargeClosed && (
                  <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-wider text-warn">Before you buy — please read</p>
                    <ul className="space-y-1.5">
                      {hostingAgreementTerms(tier).map((term) => (
                        <li key={term} className="text-[10px] text-body leading-relaxed">• {term}</li>
                      ))}
                    </ul>
                    <label className="flex items-start gap-2 cursor-pointer select-none pt-1">
                      <input
                        type="checkbox"
                        checked={agreed}
                        onChange={(e) => setAgreed(e.target.checked)}
                        className="mt-0.5 accent-emerald-500 w-3.5 h-3.5"
                      />
                      <span className="text-[10px] font-bold text-ink">OK — I have read and accept these terms.</span>
                    </label>
                    {/* The renewal choice belongs HERE, beside the price, not on the screen after
                        payment. It is ticked by default because the terms above already say the plan
                        renews — what was missing was the chance to see and change it while deciding. */}
                    <label className="flex items-start gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoRenew}
                        onChange={(e) => setAutoRenew(e.target.checked)}
                        className="mt-0.5 accent-emerald-500 w-3.5 h-3.5"
                      />
                      <span className="text-[10px] text-body leading-relaxed">
                        Renew automatically every {tier.days} days (₹{tier.priceInr} each time). Untick to pay once — the
                        plan then simply ends on its expiry date. You can change this any time.
                      </span>
                    </label>
                    <button
                      onClick={() => purchase(tier)}
                      disabled={busy || !agreed}
                      className="w-full px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-on-accent disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {busy ? 'Processing…' : `Pay ₹${tier.priceInr} from my wallet`}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-[10px] text-muted leading-relaxed">
          Need more than this — many sites, heavy traffic, or a dedicated setup? Write to us and we
          will build the plan around what you actually need, instead of selling you a bigger box.
        </p>
        </>)}
      </div>

      {/* Database */}
      <div className="flex items-start gap-3 rounded-xl border border-line px-4 py-3">
        <Database className="w-4 h-4 text-success shrink-0 mt-0.5" />
        <div>
          <p className="text-[12px] font-bold text-ink">Database — Free</p>
          <p className="text-[11px] text-muted mt-0.5">Your own database stays free. A small database and API from NavBharatAI is separate, on Publish, and is charged only after it exists.</p>
        </div>
      </div>

      {/* Coding */}
      <div className="flex items-start gap-3 rounded-xl border border-line px-4 py-3">
        <Cpu className="w-4 h-4 text-warn shrink-0 mt-0.5" />
        <div>
          <p className="text-[12px] font-bold text-ink">Coding — pay as you use</p>
          <p className="text-[11px] text-muted mt-0.5">Builds and AI assistants charge this same wallet by real usage — every charge shows in the ledger below. No subscription needed.</p>
        </div>
      </div>
    </div>
  );
}
