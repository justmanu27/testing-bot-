import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['__tests__/**/*.test.{ts,tsx}'],
    exclude: ['node_modules', 'extension', 'dist'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.css',
        'src/manifest.ts',
      ],
    },
  },
  resolve: {
    alias: {
      './@': path.resolve(__dirname, './src'),
      '@assets': path.resolve(__dirname, './public/assets'),
      '@components': path.resolve(__dirname, './src/popup/components'),
      '@lib': path.resolve(__dirname, './src/popup/lib'),
      '@hooks': path.resolve(__dirname, './src/popup/hooks'),
      '@utils': path.resolve(__dirname, './src/utils'),
    },
  },
});
