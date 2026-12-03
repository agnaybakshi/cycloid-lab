import { defineConfig } from 'vite';

// Pages uses /<repository>/; local development and other hosts default to /.
export default defineConfig({ base: process.env.CYCLOID_BASE_PATH || '/' });
