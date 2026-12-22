import { Link, useLocation } from 'react-router-dom';
import { Home, Landmark, ArrowLeftRight, LineChart, Menu } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MOBILE_TABS, activeTab, type MobileTabKey } from './mobileTabs';
import { useMoreMenu } from './MoreMenu';

const ICONS: Record<MobileTabKey, typeof Home> = {
  home: Home,
  records: Landmark,
  trade: ArrowLeftRight,
  analytics: LineChart,
  more: Menu,
};

// Phone-only primary navigation. Sits above the home indicator via the safe-area inset.
const BottomNav = () => {
  const { pathname } = useLocation();
  const { open, setOpen } = useMoreMenu();
  const current = activeTab(pathname);
  return (
    <nav
      aria-label="Primary"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-[#020617]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="grid grid-cols-5">
        {MOBILE_TABS.map((tab) => {
          const Icon = ICONS[tab.key];
          const active = tab.key === 'more' ? open : current === tab.key && !open;
          const cls = cn(
            'flex flex-col items-center justify-center gap-0.5 min-h-[56px] w-full text-[11px] transition-colors',
            active ? 'text-white' : 'text-slate-400 active:text-white',
          );
          return (
            <li key={tab.key}>
              {tab.to ? (
                <Link to={tab.to} className={cls} aria-current={active ? 'page' : undefined}>
                  <Icon className="h-5 w-5" />
                  {tab.label}
                </Link>
              ) : (
                <button type="button" className={cls} onClick={() => setOpen(true)} aria-label="More">
                  <Icon className="h-5 w-5" />
                  {tab.label}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default BottomNav;
