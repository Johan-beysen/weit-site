// @ts-check
import { defineConfig } from 'astro/config';

import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  // Vereist voor @astrojs/sitemap (absolute URL's) en voor canonical/OG-URL's.
  site: 'https://weit.be',
  build: {
    inlineStylesheets: 'never',
  },
  // Nooit scripts/assets inlinen: de CSP staat enkel script-src 'self' toe (geen
  // inline scripts) en geen data:-URI's in img-src. Zonder dit zet Vite kleine
  // <script>-blokken (< 4 KB, zoals het contactformulier) inline en blokkeert de
  // browser ze.
  vite: {
    build: {
      assetsInlineLimit: 0,
    },
  },
  // We gebruiken Astro.session niet (auth loopt via Supabase SSR cookies). Met
  // session: false maakt de @astrojs/cloudflare-adapter geen Cloudflare KV
  // SESSION-binding aan en blijft de session-runtime uit de Worker-bundle.
  session: false,
  // Oude URL van het cyberveiligheidsplan (heette eerst "nulmeting"). De
  // Cloudflare-adapter zet dit om naar een echte 301 in dist/_redirects.
  redirects: {
    '/nulmeting': { status: 301, destination: '/cyberveiligheidsplan' },
    // Projectpagina heette eerst "SBOM Monitor".
    '/projects/sbom-monitor': { status: 301, destination: '/projects/software-security-waakhond' },
    '/en/projects/sbom-monitor': { status: 301, destination: '/en/projects/software-security-waakhond' },
  },
  i18n: {
    locales: ['nl', 'en'],
    defaultLocale: 'nl',
    routing: {
      prefixDefaultLocale: false,
    },
  },
  adapter: cloudflare(),
  integrations: [
    sitemap({
      // Klantportaal is niet publiek/indexeerbaar - hoort niet in de sitemap.
      filter: (page) => !page.includes('/portal/'),
      i18n: {
        defaultLocale: 'nl',
        locales: {
          nl: 'nl-BE',
          en: 'en',
        },
      },
    }),
  ],
});