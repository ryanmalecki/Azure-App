// @ts-check
import eslint from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig([
  {
    files: ['src/**/*.ts'],
    extends: [eslint.configs.recommended, tseslint.configs.recommended, tseslint.configs.stylistic],
    rules: {
      // Keep the shared package framework-agnostic.
      'no-restricted-imports': ['error', { patterns: ['@angular/*', 'ag-grid-*', 'node:*', 'rxjs*'] }],
    },
  },
]);
