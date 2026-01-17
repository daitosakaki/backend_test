// backend/vitest.config.ts

/**
 * Vitest Configuration
 * Test framework configuration for the backend
 */

import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    // Enable globals (describe, it, expect, etc.)
    globals: true,

    // Node environment for backend tests
    environment: 'node',

    // Setup files run before each test file
    setupFiles: ['./test/setup.ts'],

    // Include pattern for test files
    include: ['test/**/*.test.ts'],

    // Exclude patterns
    exclude: ['node_modules', 'dist', 'test/fixtures'],

    // Test timeout
    testTimeout: 30000,

    // Hook timeout
    hookTimeout: 30000,

    // Isolate tests
    isolate: true,

    // Run tests sequentially for database consistency
    sequence: {
      shuffle: false,
    },

    // Coverage configuration
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      exclude: [
        'node_modules',
        'dist',
        'test',
        '**/*.d.ts',
        '**/*.test.ts',
        '**/index.ts',
        'src/config/env.ts',
      ],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 60,
        statements: 70,
      },
    },

    // Reporter
    reporters: ['verbose'],

    // Pool options - use forks for database tests
    pool: 'forks',
  },

  // Path aliases
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
      '@config': path.resolve(__dirname, './config'),
      '@modules': path.resolve(__dirname, './modules'),
      '@shared': path.resolve(__dirname, './shared'),
      '@plugins': path.resolve(__dirname, './plugins'),
      '@test': path.resolve(__dirname, './test'),
    },
  },
});
