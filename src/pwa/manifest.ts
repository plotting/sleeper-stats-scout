import type { ManifestOptions } from 'vite-plugin-pwa';

const THEME = '#020617';

export const manifest: Partial<ManifestOptions> = {
  name: "Matzie's Dynasty League",
  short_name: "Matzie's",
  description: 'Stats, standings, trades and history for Matzie\'s Dynasty League',
  display: 'standalone',
  start_url: '/',
  scope: '/',
  theme_color: THEME,
  background_color: THEME,
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
