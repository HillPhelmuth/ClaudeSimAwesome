import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', '.shots', 'assets-src', 'public']),
  {
    files: ['**/*.{js,jsx,mjs}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    // Node scripts and tests
    files: ['scripts/**/*.{js,mjs}', 'tests/**/*.js', 'tools/**/*.mjs', 'vite.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // The fight runs in an imperative controller (60 Hz loop, three.js) that React only hosts.
    // React Compiler purity rules don't fit that model, so they are relaxed for UI screens.
    files: ['src/ui/**/*.{js,jsx}'],
    rules: {
      'react-hooks/refs': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-refresh/only-export-components': 'off',
    },
  },
])
