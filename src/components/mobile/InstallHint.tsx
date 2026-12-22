import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { shouldShowInstallHint } from './installHint';

const KEY = 'install-hint-dismissed';

type InstallEvent = Event & { prompt: () => Promise<void> };

const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const write = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode: just hide for this visit */ } };

// Small dismissible banner above the bottom bar: Install button on Android/Chrome, instructions on iPhone.
const InstallHint = () => {
  const isMobile = useIsMobile();
  const [dismissed, setDismissed] = useState(read);
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallEvent); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!shouldShowInstallHint({ standalone, dismissed, isMobile })) return null;

  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  // Without a captured install prompt and not on iOS there is nothing useful to say (e.g. in-app browsers).
  if (!prompt && !ios) return null;

  const close = () => { write(); setDismissed(true); };
  return (
    <div className="md:hidden fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-3 rounded-lg border border-white/10 bg-slate-900/95 px-3 py-2 text-xs text-slate-200 shadow-lg">
      <span className="flex-1">
        {prompt ? "Install Matzie's on your home screen for quick access." : 'Install: tap Share, then "Add to Home Screen".'}
      </span>
      {prompt && (
        <button
          type="button"
          className="min-h-[44px] rounded-md bg-blue-600 px-3 font-medium text-white"
          onClick={async () => { await prompt.prompt(); setPrompt(null); }}
        >
          Install
        </button>
      )}
      <button type="button" aria-label="Dismiss" className="flex min-h-[44px] min-w-[44px] items-center justify-center" onClick={close}>
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

export default InstallHint;
