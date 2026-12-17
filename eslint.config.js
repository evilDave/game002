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
    // Scripts run in Node, not a browser.
    files: ['scripts/**'],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettier,
);
