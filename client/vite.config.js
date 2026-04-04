import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  cacheDir: 'node_modules/.vite-queueaway',
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    // Avoid noisy browser warnings from dependency sourcemaps in dev.
    include: ['react', 'react-dom', 'react-router-dom'],
    esbuildOptions: {
      sourcemap: false,
    },
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'scheduler'],
          'vendor-router': ['react-router-dom', '@remix-run/router'],
          'vendor-ui': ['framer-motion', 'lucide-react', 'react-hot-toast'],
          'vendor-backend-sdk': ['@supabase/supabase-js', '@stripe/stripe-js'],
          'vendor-date': ['date-fns'],
        },
      },
    },
  },
});