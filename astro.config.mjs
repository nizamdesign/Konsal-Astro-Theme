// @ts-check
import { defineConfig, envField } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import config from './src/config/config.json' with { type: 'json' };

// https://astro.build/config
export default defineConfig({
  site: process.env.SITE_URL || config.site.url,
  // Pages are pre-rendered from Strapi at build time. Rebuild (e.g. from a
  // Strapi webhook) to publish content changes in production.
  output: 'static',
  trailingSlash: 'ignore',
  build: {
    // Webflow's stylesheets are order-sensitive; keep them as one external file.
    inlineStylesheets: 'never',
  },
  integrations: [
    sitemap({
      filter: (page) => !/\/(401|404)\/?$/.test(page),
    }),
  ],
  env: {
    schema: {
      // Leave unset to build from the bundled demo content (src/data/demo-content.json).
      STRAPI_URL: envField.string({ context: 'server', access: 'public', optional: true }),
      STRAPI_API_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
});
