import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

// The rules engine must work out the same match in every browser, so anything a browser may round differently, and
// anything that depends on the clock or on chance, is banned there. src/sim/num.js has the replacements.
const inexact = ['random', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'hypot', 'pow', 'exp', 'log', 'log2', 'log10', 'cbrt', 'sinh', 'cosh', 'tanh', 'expm1', 'log1p']

export default defineConfig([
  globalIgnores(['dist', '.shots']),
  {
    files: ['**/*.{js,jsx,mjs}'],
    extends: [js.configs.recommended, reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
  },
  {
    files: ['src/sim/**', 'src/ai/**', 'src/maps/**', 'src/content/**', 'src/modes/**'],
    rules: {
      'no-restricted-properties': ['error', ...inexact.map((property) => ({ object: 'Math', property, message: 'Use src/sim/num.js, which gives the same result everywhere.' }))],
      'no-restricted-globals': ['error', 'Date', 'performance', 'window', 'document', 'setTimeout', 'localStorage'],
      'no-restricted-syntax': ['error', { selector: "BinaryExpression[operator='**']", message: 'Multiply instead: ** may round differently.' }],
    },
  },
  {
    files: ['scripts/**', 'tests/**', 'tools/**', 'server/**', '*.config.js'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])
