import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
      '@components': path.resolve(rootDir, 'src/components'),
      '@layouts': path.resolve(rootDir, 'src/layouts'),
      '@config': path.resolve(rootDir, 'src/config'),
      '@styles': path.resolve(rootDir, 'src/styles'),
      '@features': path.resolve(rootDir, 'src/features'),
      '@db': path.resolve(rootDir, 'src/db'),
      '@integrations': path.resolve(rootDir, 'src/integrations'),
      '@security': path.resolve(rootDir, 'src/security'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
