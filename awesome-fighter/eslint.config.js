import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', '.shots', 'public']),
  {
    files: ['**/*.{js,jsx}'],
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
  // menus drive the game object directly; it is an engine handle, not React state
  { files: ['src/**/*.jsx'], rules: { 'react-hooks/immutability': 'off', 'react-hooks/purity': 'off', 'react-refresh/only-export-components': 'off' } },
  { files: ['scripts/**', 'server/**', 'tests/**', 'tools/**', '*.config.js'], languageOptions: { globals: { ...globals.node, ...globals.browser } }, rules: { 'react-refresh/only-export-components': 'off' } },
  // the simulation must give the same answer on every machine
  { files: ['src/sim/**'], rules: { 'no-restricted-globals': ['error', 'Date', 'performance', 'window', 'document', 'navigator', 'setTimeout'], 'no-restricted-properties': ['error', ...['random', 'sin', 'cos', 'tan', 'atan', 'atan2', 'hypot', 'sqrt', 'pow', 'exp', 'log'].map((property) => ({ object: 'Math', property }))] } },
])
