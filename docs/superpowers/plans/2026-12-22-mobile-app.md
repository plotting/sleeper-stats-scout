# Mobile app (installable web app) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the league site installable to a phone home screen and genuinely usable at phone width.

**Architecture:** Same React/Vite site. `vite-plugin-pwa` adds the manifest and a service worker; a bottom tab bar replaces the hamburger as the primary phone navigation; shared UI primitives (tabs, tables, score pop-up) are fixed once so every page inherits it, then a page audit mops up the rest.

**Tech Stack:** React 18, Vite, Tailwind, Radix UI, react-router, `vite-plugin-pwa` (new), `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-22-mobile-app-design.md`

## Global Constraints
- Installable web app only; no store builds, no push notifications, no new features.
- Desktop layout unchanged (all phone changes apply below the `md` breakpoint, 768px, matching `useIsMobile`).
- Data is never served stale while online: no runtime caching of Supabase or Sleeper requests.
- Touch targets on navigation and common controls at least 44px.
- No hover-only information.
- Test commands: `npm test` (tsx --test), `npx vite build`.

## Review Focus
1. A new deploy while an old shell is cached: the app must pick up the new version (auto-update, reload prompt-free).
2. Offline / flaky signal: shell opens; data requests fail visibly rather than showing old numbers as current.
3. Content hidden behind the bottom bar or the phone's home indicator (safe-area inset + bottom padding).
4. Any page that scrolls sideways at the page level (a wide table inside a card pushing the viewport) at 390px.
5. Hover-only score pop-ups unreachable by touch.

## File Structure
- Create `src/pwa/manifest.ts` (manifest object, used by vite config and tests), `public/icons/*.png`, `scripts/make-icons.mjs`.
- Modify `vite.config.ts` (VitePWA), `index.html` (meta), `src/main.tsx` (register), `src/index.css` (safe-area helpers).
- Create `src/components/mobile/mobileTabs.ts` (tab config + `activeTab`), `src/components/mobile/BottomNav.tsx`, `src/components/mobile/InstallHint.tsx`, `src/components/mobile/installHint.ts`.
- Modify `src/App.tsx`, `src/components/Navigation.tsx`, `src/components/ui/tabs.tsx`, `src/components/ui/table.tsx`, `src/components/shared/ScoreHover.tsx`, plus the pages the audit flags.

---

### Task 1: Installable (manifest, icons, service worker)

**Files:** Create `src/pwa/manifest.ts`, `scripts/make-icons.mjs`, `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`; Modify `vite.config.ts`, `index.html`, `src/main.tsx`, `package.json`; Test `scripts/pwa-manifest.test.ts`.

**Interfaces:** Produces `export const manifest: ManifestOptions` (name "Matzie's Dynasty League", short_name "Matzie's", `display: "standalone"`, `start_url: "/"`, `theme_color` and `background_color` `#020617`, icons 192/512/maskable).

- [ ] **Step 1:** Test `manifest has what the home screen needs`: asserts `display === "standalone"`, `start_url === "/"`, theme/background `#020617`, an icon of 192 and 512 `sizes` with `type: "image/png"`, and one with `purpose` containing `maskable`.
- [ ] **Step 2:** Run `npx tsx --test scripts/pwa-manifest.test.ts`; expect FAIL (module missing).
- [ ] **Step 3:** Implement `src/pwa/manifest.ts`. Add `vite-plugin-pwa` to devDependencies (`npm i -D vite-plugin-pwa`); in `vite.config.ts` add `VitePWA({ registerType: "autoUpdate", manifest, workbox: { navigateFallback: "/index.html", runtimeCaching: [] } })` (precache shell only; no API caching). Register via `registerSW({ immediate: true })` in `src/main.tsx`.
- [ ] **Step 4:** Write `scripts/make-icons.mjs` rendering `public/favicon.svg` to the four PNGs on the `#020617` background (maskable has 20% padding) with Playwright; run it, commit the PNGs. Add `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">` to `index.html`.
- [ ] **Step 5:** Run the test (PASS) and `npx vite build`; expect `dist/manifest.webmanifest` and `dist/sw.js` to exist.
- [ ] **Step 6:** Commit.

### Task 2: Phone shell (meta, safe areas, bottom tab bar)

**Files:** Create `src/components/mobile/mobileTabs.ts`, `BottomNav.tsx`; Modify `index.html`, `src/index.css`, `src/App.tsx`, `src/components/Navigation.tsx`; Test `scripts/mobile-tabs.test.ts`.

**Interfaces:** Produces `export const MOBILE_TABS: Array<{ key: "home"|"records"|"trade"|"analytics"|"more"; label: string; to?: string }>` and `export function activeTab(pathname: string): "home"|"records"|"trade"|"analytics"|"more"`. Mapping: `/` and `/team/*`, `/weekly-scores`, `/head-to-head`, `/weekly-records` -> home; `/records` -> records; `/trade-market`, `/trade-calculator`, `/trades` -> trade; `/analytics` -> analytics; everything else -> more.

- [ ] **Step 1:** Tests: `activeTab('/')==='home'`, `('/team/4')==='home'`, `('/records')==='records'`, `('/trade-calculator')==='trade'`, `('/trades')==='trade'`, `('/analytics')==='analytics'`, `('/draft')==='more'`, `('/admin')==='more'`.
- [ ] **Step 2:** Run; expect FAIL. Implement `mobileTabs.ts`; run; expect PASS.
- [ ] **Step 3:** `BottomNav.tsx`: fixed bottom bar, five buttons (44px+ high, icon + label), visible only `md:hidden`, `pb-[env(safe-area-inset-bottom)]`; "More" opens the existing drawer (lift the `Sheet` open state from `Navigation.tsx` via a small exported hook/context). `index.html` viewport gets `viewport-fit=cover` and `<meta name="theme-color" content="#020617">`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style=black-translucent`.
- [ ] **Step 4:** In `App.tsx` render `<BottomNav/>` and give `<main>` `pb-24 md:pb-6` (bottom bar height plus safe area); on phones hide the top bar's hamburger in favour of "More" but keep the brand.
- [ ] **Step 5:** `npm test`, `npx vite build`; Commit.

### Task 3: Shared primitives (tabs, tables, tap-to-open scores)

**Files:** Modify `src/components/ui/tabs.tsx`, `src/components/ui/table.tsx`, `src/components/shared/ScoreHover.tsx`; Create `src/lib/touch.ts`; Test `scripts/touch.test.ts`.

**Interfaces:** Produces `export function canHover(matchMedia: (q: string) => { matches: boolean }): boolean` (true when `(hover: hover) and (pointer: fine)` matches).

- [ ] **Step 1:** Test `canHover` returns true for a matchMedia stub that matches the query and false otherwise.
- [ ] **Step 2:** Run (FAIL); implement `src/lib/touch.ts`; run (PASS).
- [ ] **Step 3:** `TabsList`: `justify-start` below `md` (keep `md:justify-center`), `snap-x`, hide scrollbar, `max-w-full`; `TabsTrigger` min height 40px.
- [ ] **Step 4:** `Table` wrapper: keep `overflow-auto`, add `-mx-1 px-1` so edges don't clip; `TableHead`/`TableCell` first child stays sticky only when the table has `data-sticky-first` (add `[&[data-sticky-first]_tr>*:first-child]:sticky ...` classes).
- [ ] **Step 5:** `ScoreHover`: when `!canHover(window.matchMedia)` render the same content inside a Radix `Popover` (`@/components/ui/popover`) opened by tap; keep Tooltip on hover devices.
- [ ] **Step 6:** `npm test`, build; Commit.

### Task 4: Install hint

**Files:** Create `src/components/mobile/installHint.ts`, `InstallHint.tsx`; Modify `src/App.tsx`; Test `scripts/install-hint.test.ts`.

**Interfaces:** Produces `export function shouldShowInstallHint(i: { standalone: boolean; dismissed: boolean; isMobile: boolean }): boolean` (true only on a phone, not already installed, not dismissed).

- [ ] **Step 1:** Test: shows on phone/not installed/not dismissed; hidden when standalone, when dismissed, and on desktop.
- [ ] **Step 2:** Run (FAIL); implement; run (PASS).
- [ ] **Step 3:** `InstallHint.tsx`: small dismissible banner above the bottom bar. Android/Chrome uses the captured `beforeinstallprompt` ("Install" button); iOS Safari shows "Tap Share, then Add to Home Screen". Dismissal stored in `localStorage` (try/catch); standalone detected with `matchMedia('(display-mode: standalone)')` or `navigator.standalone`.
- [ ] **Step 4:** Commit.

### Task 5: Page audit and fixes at 390px

**Files:** the pages and components the audit flags (expected: `Seasons`, `StandingsTable`, `Records` sections, `Analytics` tabs including `PlayoffScenarios`/`SeasonSim`, `HeadToHead`, `TradeMarket`, `TradeCalculator`, `TeamPage`, `WeeklyScores`).

- [ ] **Step 1:** Write a throwaway Playwright harness in the scratchpad (not committed) that loads each route at 390x844 against a stubbed Supabase client with sample data and records `document.documentElement.scrollWidth > clientWidth` plus a screenshot per route.
- [ ] **Step 2:** For each route with page-level horizontal overflow or clipped content, fix it at the source (wrap the wide element in `overflow-x-auto`, collapse multi-column grids with `grid-cols-1 md:grid-cols-N`, replace fixed widths with `max-w-full`/responsive widths; `PlayoffScenarios` result columns: replace the inline `repeat(n, ...)` grid with `grid-cols-1 md:grid-cols-N`).
- [ ] **Step 3:** Re-run the harness; expect zero routes with page-level horizontal overflow; review screenshots of the main pages.
- [ ] **Step 4:** `npm test`, `npx vite build`; Commit.

### Task 6: Docs and hand-off

**Files:** Modify `README.md`.

- [ ] **Step 1:** Add a short "Install on your phone" section (iPhone: Safari > Share > Add to Home Screen; Android: Chrome > Install app).
- [ ] **Step 2:** Final `npm test` and `npx vite build`; push branch and open the PR (description lists what was checked and what wasn't: real data on a real phone).

## Self-review
- Spec coverage: installable (T1), phone navigation (T2), layouts (T3, T5), tap pop-ups (T3), touch targets (T2, T3), install help (T4, T6). Offline-shell without stale data: T1 (`runtimeCaching: []`).
- Types consistent: `MOBILE_TABS` keys match `activeTab` return; `canHover` signature used only in T3; `shouldShowInstallHint` only in T4.
- Review Focus tests: stale shell and offline are covered by the build check (T1) and registration config; safe-area/padding by the audit screenshots (T5); overflow by the harness (T5); hover by `canHover` test (T3).
