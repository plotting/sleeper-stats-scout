# Mobile app (installable web app) — design

## Intent
League members mostly look at standings, odds and the playoff scenarios from their phones, often during games. The site should feel like an app on a phone: an icon on the home screen that opens full-screen, fast to open, and pages that are laid out for a thumb rather than a mouse.

## Goals
- Installable: home-screen icon, full-screen launch, themed status bar, offline shell so the last-viewed pages open instantly.
- Phone navigation: a bottom tab bar for the main places, the existing drawer for the long list and the teams.
- Page layouts that work at ~390px wide, starting with Seasons, Standings, Records, Analytics, Trade Hub; wide tables scroll sideways with a frozen first column; matrices and cards stack.
- No hover-only information: score pop-ups open on tap.
- Touch targets of at least 44px on the navigation and the common controls.

## Non-goals
- App Store / Play Store builds (decided against: accounts, fees, per-update review).
- Push notifications, new features, or changes to data and calculations.
- Redesigning the desktop layout.

## Anti-goals
- A phone layout that hides information the desktop shows, or an offline cache that shows stale league data as if it were current.

## Approaches considered
1. **Installable web app on the existing site (chosen).** Manifest, icons, service worker; mobile layout work in place. Same code, updates on every merge, no accounts or fees.
2. Wrap the site in a native shell (Capacitor). Gets store presence, but needs developer accounts, a native build and review per update, for little gain over (1).
3. Separate mobile app (React Native). Best native feel, but a second codebase for a 14-year league stats site.

## Decisions (theirs): home-screen icon, no store release.

## My calls (builder's discretion, correct me)
- Service worker via `vite-plugin-pwa`: precache the app shell; network-first for Supabase/Sleeper requests so data is never stale when online; no data caching beyond what react-query already holds.
- Bottom bar tabs: Home, Records, Trade Hub, Analytics, More (opens the existing drawer). Shown below the `md` breakpoint only; main content gets bottom padding and safe-area insets.
- Icons generated from the existing trophy mark (`favicon.svg`): 192 and 512 PNG, maskable, apple-touch-icon.
- Verification: screenshots at 390×844 with sample data for each key page (the sandbox cannot reach the real database); no claim about real data.

## Left to the builder
Per-page layout fixes after the audit; exact wording of the install hint.
