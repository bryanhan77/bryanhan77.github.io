// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  // Served from the custom domain root (see public/CNAME), so no `base` is needed.
  site: 'https://bryanhan.io',
});
