import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  publicDir: false,
  server: { proxy: { '/api': 'http://127.0.0.1:' + (process.env.API_PORT || process.env.PORT || '3000') } },
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        postcardDemo: fileURLToPath(new URL('./lifebridge-postcard-demo.html', import.meta.url)),
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        knowledge: fileURLToPath(new URL('./knowledge.html', import.meta.url))
      }
    }
  }
});
