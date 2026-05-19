import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import react from '@astrojs/react';
import rehypeBlockIds from './src/plugins/rehype-block-ids';

export default defineConfig({
  output: 'server',
  adapter: vercel({
    maxDuration: 60,
  }),
  integrations: [react()],
  markdown: {
    rehypePlugins: [rehypeBlockIds],
  },
});
