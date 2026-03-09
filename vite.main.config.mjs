import { defineConfig } from 'vite';

// https://vitejs.dev/config
export default defineConfig({
  build: {
    rollupOptions: {
      external: [
        '@prisma/client',
        '@prisma/adapter-better-sqlite3',
        'better-sqlite3',
        'bindings',
        'file-uri-to-path',
      ],
    },
  },
});
