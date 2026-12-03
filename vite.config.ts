import { defineConfig } from 'vite';
import { sitePlugin } from './scripts/sitePlugin';

// Pages uses /<repository>/; local development and other hosts default to /.
export default defineConfig({ base: process.env.CYCLOID_BASE_PATH || '/', plugins: [sitePlugin()] });
