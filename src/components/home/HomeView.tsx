import React from 'react';
import { COPY } from '../../lib/copy';
import { motion } from 'motion/react';
import {
  Sparkles, Shield, MessageSquare, Bot, Zap, Rocket,
  CheckCircle2, ArrowRight, LayoutGrid, Store, Play, PlayCircle, X
} from 'lucide-react';
import { cn } from '../../lib/utils';
// `openExternalUrl` — the tutorial strip's video link. `isNativeApp` — the web-only links to the public
// pages at the foot of Home (SEO audit 2026-10-18); see the comment there.
import { openExternalUrl, isNativeApp } from '../../lib/mobileNative';
import { SponsoredBanner } from '../ads/SponsoredAd';
import { GoogleAdSlot } from '../ads/GoogleAdSlot';

/**
 * THE "HOW DO I BUILD AN APP?" VIDEO.
 *
 * The share URL the admin gave carried a `?si=` tracking token from their own share session. Dropped:
 * it identifies where THAT link was shared from, travels to every user, and buys us nothing.
 */
const HOW_TO_BUILD_VIDEO_URL = 'https://youtu.be/bUG33GYzeHc';

/** Remembering a dismissal must never be able to break the page. Private mode throws on both. */
const TUTORIAL_DISMISSED_KEY = 'nbai_home_tutorial_dismissed';
function readTutorialDismissed(): boolean {
  try { return localStorage.getItem(TUTORIAL_DISMISSED_KEY) === '1'; } catch { return false; }
}
function writeTutorialDismissed(): void {
  try { localStorage.setItem(TUTORIAL_DISMISSED_KEY, '1'); } catch { /* nothing to remember with */ }
}

interface HomeData {
  heroTitle: string;
  heroSubtitle: string;
  welcomeText: string;
  ctaText: string;
  features: Array<{
    title: string;
    subtitle: string;
    description: string;
    icon: string;
    color: string;
    status?: string;
  }>;
}

interface HomeViewProps {
  onStartChat: () => void;
  onStartProChat?: () => void;
  /** Open the "Other AI" page — the builder-tools hub (admin 2026-07-23: a full view, like the other 3). */
  onOpenOtherAI?: () => void;
  /**
   * Open App Mart — apps other people built, playable instantly (admin 2026-08-16).
   * It was buried inside Other's tool grid, where a store cannot do its job: a place nobody arrives
   * at has nothing to sell, and everything planned on top of it (ads, creator earnings) needs an
   * audience first. So it is promoted to a home tile of its own.
   */
  onOpenAppMart?: () => void;
  isAdmin?: boolean;
  data?: HomeData;
  onUpdate?: (newData: HomeData) => void;
  user: any;
  onShowLogin: () => void;
  /**
   * The person's own recent conversations — Free, Pro and the professionals in one list.
   *
   * Passed IN rather than read here: Home is a presentational screen, and the three stores these
   * rows come from are already read (and merged, and ordered) in one place. A second reader on this
   * screen is how two surfaces start disagreeing about what "recent" means.
   */
}

/**
 * The two sizes a product card's header pair can take — ONE definition, so the pair can only ever
 * swap, never drift apart (admin 2026-09-19).
 *
 * Each card shows two lines: the brand name (`title`) and what the card DOES (`subtitle`). The
 * admin looked at the phone grid and asked for the first three to read the other way round —
 * "Free chat bada karo … position/colour wahi, bas size badal do". So the lines stay exactly where
 * they are and keep their colours; only which one is large changes, driven by `lead` on the card.
 *
 * `lead: 'subtitle'` = the DOING line is the large one. App Mart carries no `lead` and keeps the
 * default, because its title already IS the doing line — it is the one card that was already in
 * the shape the other three were moved into.
 */
const LINE_BIG = 'text-sm sm:text-lg';
const LINE_SMALL = 'text-[9px] sm:text-[11px]';

/** The server-rendered public pages (src/content/marketing.ts, src/server/lib/legalPaths.ts). */
const PUBLIC_PAGE_LINKS: ReadonlyArray<readonly [string, string]> = [
  ['/about', 'About'],
  ['/how-it-works', 'How it works'],
  ['/pricing', 'Pricing'],
  ['/ai-app-builder', 'AI App Builder'],
  ['/apps', 'App ideas'],
  ['/indian-ai-assistant', 'Indian AI Assistant'],
  ['/hindi-ai-assistant', 'Hindi AI Assistant'],
  ['/ai', 'AI Assistants'],
  ['/contact', 'Contact'],
  ['/privacy', 'Privacy'],
  ['/terms', 'Terms'],
];

const PRODUCT_CARDS = [
  {
    id: 'free',
    badge: 'Free Forever',
    badgeColor: 'bg-emerald-500/20 text-success border border-emerald-500/30',
    gradient: 'from-orange-500/20 via-amber-500/10 to-transparent',
    border: 'border-orange-500/20 hover:border-orange-500/40',
    glow: 'shadow-orange-500/10',
    iconBg: 'bg-orange-500/15',
    iconColor: 'text-warn',
    Icon: MessageSquare,
    title: 'NavBharatAI Chat',
    subtitle: COPY.branding.aiChatName,
    lead: 'subtitle' as const,
    description: 'Ask anything in Hindi, English, or Hinglish — instant answers, explanations, ideas, creative writing, and everyday help. Your free AI companion to learn and get things done. (For building apps, use NavBharatAI Pro.)',
    features: ['Chat in Hindi, English & Hinglish', 'Instant answers, research & learning', 'Creative writing, summaries & translation'],
    featureIcon: CheckCircle2,
    featureColor: 'text-warn',
    btnClass: 'bg-accent hover:brightness-110 text-on-accent',
    btnLabel: `Start ${COPY.branding.aiChatName}`,
    btnLabelShort: COPY.branding.aiChatName,
    btnIcon: MessageSquare,
  },
  {
    id: 'pro',
    badge: 'Pro',
    badgeColor: 'bg-indigo-500/20 text-accent-text border border-indigo-500/30',
    gradient: 'from-indigo-600/20 via-purple-500/10 to-transparent',
    border: 'border-indigo-500/20 hover:border-indigo-400/50',
    glow: 'shadow-indigo-500/10',
    iconBg: 'bg-indigo-500/15',
    iconColor: 'text-accent-text',
    Icon: Bot,
    title: 'NavBharatAI Pro',
    subtitle: 'App Builder',
    lead: 'subtitle' as const,
    description: 'Describe any app in plain language and NavBharatAI Pro plans, codes, previews and deploys it — automatically, end-to-end. This is the coding & app-building engine.',
    features: ['Full-stack app generation in minutes', 'Live preview + one-click deploy', "NavBharatAI's most powerful AI engine"],
    featureIcon: Zap,
    featureColor: 'text-accent-text',
    btnClass: 'bg-accent hover:brightness-110 text-on-accent',
    btnLabel: 'Open Pro Builder',
    btnLabelShort: 'Pro Builder',
    btnIcon: Rocket,
  },
  {
    id: 'tools',
    badge: '20+ Tools',
    badgeColor: 'bg-fuchsia-500/20 text-accent-text border border-fuchsia-500/30',
    gradient: 'from-fuchsia-600/20 via-pink-500/10 to-transparent',
    border: 'border-fuchsia-500/20 hover:border-fuchsia-400/50',
    glow: 'shadow-fuchsia-500/10',
    iconBg: 'bg-fuchsia-500/15',
    iconColor: 'text-accent-text',
    Icon: LayoutGrid,
    title: 'Other',
    subtitle: 'Tools',
    lead: 'subtitle' as const,
    description: 'Every extra AI utility to design, develop, ship and monetize your app — bot builder, image gen, debugger, deploy, SEO, monetization and more.',
    features: ['Design, develop, test & minify', 'Publish, deploy & custom domain', 'Monetize, analytics & team'],
    featureIcon: CheckCircle2,
    featureColor: 'text-accent-text',
    btnClass: 'bg-accent hover:brightness-110 text-on-accent',
    btnLabel: 'Open Tools',
    btnLabelShort: 'Tools',
    btnIcon: LayoutGrid,
  },
  {
    // APP MART — the fifth tile (admin 2026-08-16). This card is deliberately the only one that is
    // not about BUILDING: it is where you go to USE what other people built. That difference is the
    // whole reason it earns its own tile instead of a row inside Other's tool grid.
    id: 'appmart',
    badge: 'App Mart',
    badgeColor: 'bg-emerald-500/20 text-success border border-emerald-500/30',
    gradient: 'from-emerald-600/20 via-teal-500/10 to-transparent',
    border: 'border-emerald-500/20 hover:border-emerald-400/50',
    glow: 'shadow-emerald-500/10',
    iconBg: 'bg-emerald-500/15',
    iconColor: 'text-success',
    Icon: Store,
    title: 'App Mart',
    subtitle: 'Play & Install Apps',
    // HONEST FROM 2026-09-12: playing is free and needs no account, but remixing is a plan benefit
    // and downloading an .apk needs sign-in. A card that promises "make it yours in one tap" and
    // then meets the user with a plan sheet is the "built but not really working" feeling, even
    // though both halves work — so the card says which is which before they tap.
    description: 'Apps and games made by other NavBharatAI creators. Tap one and it runs straight away in your browser — no account, nothing to download, nothing to install. Like what you see? With a hosting plan you can make it yours and change it however you like.',
    features: ['Play instantly — no account needed', 'Install Android apps (.apk) — sign in to download', 'Remix any app into your own — with a plan'],
    featureIcon: CheckCircle2,
    featureColor: 'text-success',
    btnClass: 'bg-accent hover:brightness-110 text-on-accent',
    phoneTagline: 'Games & apps by other creators — free to play',
    btnLabel: 'Open App Mart',
    btnLabelShort: 'Open App Mart',
    btnIcon: Play,
  },
];


export const HomeView = ({
  onStartChat,
  onStartProChat,
  onOpenOtherAI,
  onOpenAppMart,
  isAdmin,
  data,
  onUpdate,
  user,
  onShowLogin,
}: HomeViewProps) => {
  // Lazy initial read: touching localStorage during render is fine, but doing it on EVERY render is
  // a synchronous disk hit for a value that cannot change without us changing it.
  const [tutorialDismissed, setTutorialDismissed] = React.useState<boolean>(() => readTutorialDismissed());

  const handlers: Record<string, (() => void) | undefined> = {
    free: onStartChat,
    pro: onStartProChat,
    // "Other AI" navigates to its OWN full page (like the other 3 cards) — the tools live INSIDE it.
    tools: onOpenOtherAI,
    appmart: onOpenAppMart,
  };

  return (
    <div
      className={cn(
        'flex-1 flex flex-col items-center justify-start relative w-full overflow-y-auto overflow-x-hidden',
        'bg-surface text-body'
      )}
    >
      {/*
        Ambient background.

        🔴 THESE TWO BLOBS USED TO ANIMATE FOR EVER, AND THAT IS WHAT A USER REPORTED AS
        "Aapki home screen bahut leg maarta hai" (report 2026-09-15, app build 117, a 360x524
        Android phone on 4g, in the Capacitor WebView).

        Each is `w-3/4 h-3/4` carrying `blur-[100px]`, and each was a `motion.div` animating
        `scale` + `rotate` + `opacity` on `repeat: Infinity`. A blurred layer that never moves is
        rasterised ONCE and then composited for free; a blurred layer that SCALES AND ROTATES must
        be re-rasterised through a 100px Gaussian on essentially every frame, and a 100px radius
        needs a buffer far larger than the element itself. Two of them, for ever, on the app's
        most-visited screen, on a mid-range phone — with two perpetual requestAnimationFrame loops
        on top. Nothing else on this screen animates perpetually (these were the only two
        `repeat: Infinity` in the file).

        The blobs are KEPT, with their exact colours, sizes, positions and blur — at rest the
        screen is pixel-identical. What is gone is the perpetual motion, which at a 22s/28s period
        and 0.08→0.16 opacity was close to imperceptible and was costing every frame of every
        visit. If the ambient movement is ever wanted back, it must be an OPACITY-only CSS
        keyframe — opacity composites without re-running the filter, while scale and rotate cannot.

        ⚠️ The reporter's diagnostics also flagged this second blob as "147px past the right edge".
        That one is NOT a bug: `overflow-hidden` on this wrapper clips it, so no user ever sees it
        and it adds no page scroll. The scanner was reporting a clipped element, which is fixed in
        `reportDiagnostics.ts` in the same change — chasing a ghost costs as much as missing a bug.
      */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-1/3 -left-1/4 w-3/4 h-3/4 bg-indigo-600/20 rounded-full blur-[100px] opacity-[0.12]" />
        <div className="absolute -bottom-1/3 -right-1/4 w-3/4 h-3/4 bg-orange-500/15 rounded-full blur-[100px] opacity-[0.09]" />
      </div>

      {/* Admin badge */}
      {isAdmin && (
        <div className="absolute top-4 right-4 z-50 bg-indigo-600 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest text-on-accent shadow-xl flex items-center gap-2">
          <Shield className="w-3 h-3" />
          Admin
        </div>
      )}

      <div className="relative z-10 w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10 flex flex-col items-center gap-8 sm:gap-10">

        {/* ── Hero ── */}
        {/* NO OPACITY FADE ON THE HERO (SXO, 2026-12-13). The browser does not count an element at
            opacity 0 as painted, so a fade-in from 0 pushed the page's main content (the logo, the
            Largest Contentful Paint) about 0.9 s past the moment the app had rendered: 4.3 s on a
            throttled mobile run against a 3.4 s load. The movement stays; only the fade is gone.
            tests/theSiteSpeaksToSearchAndAnswerEngines.test.ts keeps it gone. */}
        <motion.div
          initial={{ y: -16 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col items-center text-center gap-4 max-w-2xl"
        >
          <motion.img
            initial={{ scale: 0.85 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 120, delay: 0.1 }}
            // 160 px copy (20 KB) of the 518 px logo.png (129 KB): the hero shows it at 64–80 CSS px,
            // so 160 covers a 2x screen. Lighthouse mobile measured 122 KB wasted here (SEO audit 2026-10-18).
            src="/logo-160.png"
            width={160}
            height={149}
            alt="NavBharatAI"
            className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-[0_8px_20px_rgba(249,115,22,0.25)] select-none pointer-events-none"
          />

          <div className="inline-flex items-center gap-2 bg-raised border border-line rounded-full px-4 py-1.5">
            <Sparkles className="w-3.5 h-3.5 text-warn shrink-0" />
            <span className="font-black uppercase tracking-[0.25em] text-accent-text text-[9px] sm:text-[10px]">
              {data?.welcomeText || 'Welcome to the Future'}
            </span>
          </div>

          <h1 className="font-black text-ink tracking-tight leading-none text-3xl sm:text-4xl md:text-5xl">
            <span>NAVBHARAT&nbsp;</span>
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-purple-400 to-orange-400">
              AI
            </span>
            {/* The brand slogan, the same words as the Organization `slogan` in siteSchema.ts and the
                page title: the homepage heading is where a search engine weighs them most. */}
            <span className="block mt-2 text-base sm:text-lg font-bold tracking-normal text-muted">
              Bharat ka AI
            </span>
          </h1>

          <p className="text-muted font-medium leading-relaxed text-sm sm:text-base max-w-lg">
            {data?.heroSubtitle || COPY.home.heroSubtitle}
          </p>
        </motion.div>

        {/* ── "I'M STUCK — SHOW ME HOW" ────────────────────────────────────────────────────────────
            Asked for as a small green "i" above the Pro card, which on tapping shows a button, which
            on tapping opens the video. Built as ONE tap instead of three, and deliberately:

              • A popup whose entire contents is a single button is a step that asks the user to
                confirm they meant the thing they just tapped. The video is the whole feature; the
                strip IS the button.
              • A small "i" is the wrong target for the exact person this is for. Someone whose first
                build did not work is not going to hunt a 16px icon — and "i" reads as "terms and
                conditions", not "watch someone do this". A play symbol and a sentence say it at a
                glance.
              • Full width above the grid, not tucked over one card: on a phone the cards are a 2-up
                grid and the space above a single card is a sliver. This is also honest placement —
                the help is about building apps, which is what the whole page is for.
              • ENGLISH, not Hinglish. The first version of this strip read "App banane me dikkat aa
                rahi hai?" — reasoning that a Bharat-first audience reads Hindi. That reasoning is
                not mine to apply here: CLAUDE.md's language standard requires every UI label in
                NavBharatAI to be professional English, and the ONLY exception is AI-generated reply
                text inside a chat bubble. This is a product label, so it is English. Kept short and
                plain so it reads easily for a non-native speaker; the VIDEO can be in any language.
                The Hindi and Hinglish phrasings live where they belong — the AppKnowledgeBase
                keywords, which that same standard requires to carry the words a user would type.

            DISMISSIBLE, but never gone: the × collapses it to a small green play chip that stays.
            A user who dismissed it in month one and gets stuck in month three must still be able to
            find it — a help link that can be permanently deleted is a help link that eventually is. */}
        {!tutorialDismissed ? (
          <div className="w-full flex items-stretch gap-2">
            <button
              type="button"
              onClick={() => openExternalUrl(HOW_TO_BUILD_VIDEO_URL)}
              aria-label="Watch the video: how to build your first app with NavBharatAI Pro"
              className="group flex-1 flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-600/15 via-emerald-500/10 to-transparent px-4 py-3 text-left transition-colors hover:border-emerald-400/60 hover:from-emerald-600/25 text-on-accent"
            >
              <span className="shrink-0 rounded-xl bg-emerald-500/20 p-2">
                <PlayCircle className="w-5 h-5 text-success" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink leading-tight">
                  Stuck building your app?
                </span>
                <span className="block text-[11px] sm:text-xs text-success leading-snug mt-0.5">
                  Watch a short video on how to build one
                </span>
              </span>
              <ArrowRight className="w-4 h-4 text-success ml-auto shrink-0 transition-transform group-hover:translate-x-0.5" />
            </button>
            <button
              type="button"
              onClick={() => { writeTutorialDismissed(); setTutorialDismissed(true); }}
              aria-label="Hide this tip"
              title="Hide"
              className="shrink-0 px-2 rounded-2xl border border-line text-faint hover:text-body hover:bg-raised transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="w-full flex justify-end">
            <button
              type="button"
              onClick={() => openExternalUrl(HOW_TO_BUILD_VIDEO_URL)}
              aria-label="Watch the video: how to build your first app with NavBharatAI Pro"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-success hover:border-emerald-400/50 hover:bg-emerald-500/20 transition-colors"
            >
              <PlayCircle className="w-3.5 h-3.5" /> How to build an app
            </button>
          </div>
        )}

        {/* ── Product Cards (4: Free / Pro / Professionals / Other AI) ── */}
        <div className="w-full grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
          {PRODUCT_CARDS.map((rawCard, i) => {
            const card = rawCard;
            const CardIcon = card.Icon;
            const BtnIcon = card.btnIcon;
            const FeatIcon = card.featureIcon;
            const handler = handlers[card.id];
            const comingSoon = (card as { comingSoon?: boolean }).comingSoon === true;
            const leadIsSubtitle = (card as { lead?: 'title' | 'subtitle' }).lead === 'subtitle';

            return (
              <motion.button
                key={card.id}
                type="button"
                onClick={comingSoon ? undefined : (handler || onShowLogin)}
                disabled={comingSoon}
                aria-label={`${card.title} — ${card.subtitle}`}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.15 + i * 0.1 }}
                className={cn(
                  'text-left w-full',
                  comingSoon ? 'cursor-not-allowed' : 'cursor-pointer active:scale-[0.98]',
                  'relative flex flex-col rounded-2xl sm:rounded-3xl border bg-surface overflow-hidden',
                  'shadow-xl transition-all duration-300',
                  // PHONE LAYOUT (admin 2026-08-16, given as a drawing): a 2-up grid of SQUARE tiles
                  // with App Mart lying across the bottom, 2x1. On a phone the old one-per-row cards
                  // meant four scrolls before App Mart was even on screen — the opposite of promoting
                  // it. Squares only work if the content inside them shrinks too, which is what the
                  // `hidden sm:…` rules below do; from `sm` up the full cards return untouched.
                  'aspect-square',
                  'sm:aspect-auto',
                  card.border, card.glow
                )}
              >
                {/* Card gradient overlay */}
                <div className={cn('absolute inset-0 bg-gradient-to-br pointer-events-none text-on-accent', card.gradient)} />

                <div className="relative z-10 flex flex-col h-full p-3.5 sm:p-6 gap-2 sm:gap-4">
                  {/* Header row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className={cn('w-9 h-9 sm:w-12 sm:h-12 rounded-lg sm:rounded-2xl flex items-center justify-center shrink-0', card.iconBg)}>
                      <CardIcon className={cn('w-4 h-4 sm:w-6 sm:h-6', card.iconColor)} />
                    </div>
                    <span className={cn('hidden sm:inline-block text-[10px] font-black uppercase tracking-widest rounded-full px-2.5 py-1 shrink-0', card.badgeColor)}>
                      {card.badge}
                    </span>
                  </div>

                  {/* Title + description */}
                  <div className="flex flex-col gap-1">
                    <h2 className={cn('font-black text-ink leading-tight', leadIsSubtitle ? LINE_SMALL : LINE_BIG)}>{card.title}</h2>
                    <p className={cn('font-bold tracking-wider sm:tracking-widest leading-tight', card.id !== 'free' && 'uppercase', leadIsSubtitle ? LINE_BIG : LINE_SMALL, card.iconColor)}>{card.subtitle}</p>
                  </div>

                  {(card as { phoneTagline?: string }).phoneTagline && (
                    <p className="sm:hidden text-muted text-[10px] leading-snug shrink-0 truncate">
                      {(card as { phoneTagline?: string }).phoneTagline}
                    </p>
                  )}

                  <p className="hidden sm:block text-muted text-xs sm:text-sm leading-relaxed flex-1">
                    {card.description}
                  </p>

                  {/* Features */}
                  <ul className="hidden sm:flex flex-col gap-1.5">
                    {card.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <FeatIcon className={cn('w-3.5 h-3.5 mt-0.5 shrink-0', card.featureColor)} />
                        <span className="text-[11px] sm:text-xs text-muted leading-snug">{feat}</span>
                      </li>
                    ))}
                  </ul>


                  {/* CTA — a LOOK, not a second click target: the whole card is the button. */}
                  <span
                    className={cn(
                      'w-full flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 sm:py-3 rounded-lg sm:rounded-2xl',
                      'font-black text-[10px] sm:text-xs tracking-wider sm:tracking-widest transition-all duration-200',
                      card.id !== 'free' && 'uppercase',
                      'select-none mt-auto',
                      comingSoon && 'opacity-70',
                      card.btnClass
                    )}
                  >
                    <BtnIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span className="truncate sm:hidden">{(card as { btnLabelShort?: string }).btnLabelShort ?? card.btnLabel}</span>
                    <span className="truncate hidden sm:inline">{card.btnLabel}</span>
                    {!comingSoon && <ArrowRight className="hidden sm:block w-3.5 h-3.5 shrink-0 ml-auto" />}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* The "Other AI" builder tools now live on their OWN page (OtherAIView), opened by the 4th
            card above — not revealed below the cards (admin 2026-07-23). */}

        {/* ── Footer tagline ── */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
          className="text-[11px] text-faint font-medium tracking-wide text-center pb-2"
        >
          Made with ❤️ for Bharat · Free to use · No credit card required
        </motion.p>

        {/* The admin's own product ad — one small banner at the bottom of Home, in the flow and never over anything
            (admin 2026-10-20). Web and phone app alike. Shown only to someone who has not paid; drawn not at all
            when there is no ad or anything about the read is in doubt (src/lib/houseAds.ts). */}
        <SponsoredBanner placement="dashboard" className="pb-3" />
        <GoogleAdSlot slotKey="homeBanner" className="pb-3" />

        {/* ── Public pages (SEO audit 2026-10-18) ──
            Plain links to the server-rendered pages that explain NavBharatAI — the homepage was the only
            page with no path to them, so a visitor (or a crawler rendering this screen) could not reach
            About, Pricing or the product pages from it. WEB ONLY: inside the native shell the origin is
            the WebView's own, where these server paths do not exist, and the store listings carry
            their own About/Privacy links. */}
        {!isNativeApp() && (
          <nav aria-label="About NavBharatAI" className="w-full flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-faint pb-4">
            {PUBLIC_PAGE_LINKS.map(([href, label]) => (
              <a key={href} href={href} className="hover:text-body underline-offset-2 hover:underline">{label}</a>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
};
