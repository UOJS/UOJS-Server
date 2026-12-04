// ESLint, kept to a few rules that find real mistakes; Prettier sees to the formatting.
//
// - Unused variables, imports and parameters: dead code, or something that was meant to be used.
//   A name starting with _ is unused on purpose.
// - Promises nobody waits for or catches (TypeScript only, as it needs the types): a failure in
//   one goes unseen, and in a game loop the work may finish after what relies on it.
// - In plain JavaScript: names never declared.
import globals from 'globals';
import tseslint from 'typescript-eslint';

const unused = [
  'error',
  {
    args: 'after-used',
    argsIgnorePattern: '^_',
    varsIgnorePattern: '^_',
    caughtErrors: 'none',
    ignoreRestSiblings: true,
  },
];

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/',
      '**/dist/',
      '.cache/',
      'data/',
      'server/content/',
      // The local test shards and login service data (git-ignored).
      'server/shards/',
      'server/login-data/',
      // The Guidebook add-on as shipped: browser scripts for XenForo pages, and bundled libraries.
    ],
  },
  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-unused-vars': unused,
      // node:test's test() and describe() return promises the runner itself waits for.
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            {
              from: 'package',
              package: 'node:test',
              name: [
                'test',
                'describe',
                'it',
                'suite',
                'before',
                'after',
                'beforeEach',
                'afterEach',
              ],
            },
          ],
        },
      ],
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: false }],
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node } },
    rules: {
      'no-unused-vars': unused,
      'no-undef': 'error',
    },
  },
  {
    // Pages that run in a browser.
    files: ['server/web/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser } },
  },
  {
    files: ['eslint.config.js'],
    rules: { 'no-undef': 'off' },
  },
);
