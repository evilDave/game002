import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['dist', 'node_modules', '.wrangler']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // The records server runs on Cloudflare Workers, not in a browser.
    files: ['server/**'],
    languageOptions: {
      globals: globals.serviceworker,
    },
  },
  {
    // Scripts and tools run in Node, not a browser (but for the racer's page modules).
    files: ['scripts/**', 'tools/**'],
    ignores: ['tools/racer/browser/**'],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettier,
);
