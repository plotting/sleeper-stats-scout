export type MobileTabKey = 'home' | 'records' | 'trade' | 'analytics' | 'more';

// "records" is the Hall tab: Records is folded into The Hall (see Navigation.tsx).
export const MOBILE_TABS: Array<{ key: MobileTabKey; label: string; to?: string }> = [
  { key: 'home', label: 'Home', to: '/' },
  { key: 'records', label: 'Hall', to: '/hall' },
  { key: 'trade', label: 'Trades', to: '/trades' },
  { key: 'analytics', label: 'Analytics', to: '/analytics' },
  { key: 'more', label: 'More' },
];

const starts = (p: string, base: string) => p === base || p.startsWith(base + '/');

export function activeTab(pathname: string): MobileTabKey {
  if (pathname === '/') return 'home';
  if (['/team', '/current-season', '/weekly-scores', '/head-to-head', '/weekly-records'].some((b) => starts(pathname, b))) return 'home';
  if (['/records', '/hall'].some((b) => starts(pathname, b))) return 'records';
  if (['/trades', '/trade-market', '/trade-calculator'].some((b) => starts(pathname, b))) return 'trade';
  if (starts(pathname, '/analytics')) return 'analytics';
  return 'more';
}
