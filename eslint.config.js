/*
 * File: eslint.config.js
 * Author: Nipuna Lakruwan
 * Date: 2026-11-29
 * Action: Added (new file; previously none)
 * Description: ESLint flat config. The project had no linter before. This adds the recommended
 *              JavaScript and TypeScript rules plus the React hooks rules, so mistakes like a
 *              missing effect dependency or an unused variable are caught in CI. Build output
 *              (dist) is ignored.
 */

import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // `const { drop: _drop, ...rest } = obj` is the usual way to leave out one key
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true, varsIgnorePattern: '^_' }],
    },
  },
);
