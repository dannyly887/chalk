import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import ts from 'typescript-eslint'

export default ts.config(
  { ignores: ['dist', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...vue.configs['flat/recommended'],
  { files: ['**/*.vue'], languageOptions: { parserOptions: { parser: ts.parser } } },
  {
    rules: {
      // TypeScript checks this, and knows about browser globals.
      'no-undef': 'off',
      // Long lines hide logic. Rows of plain data, such as the starter exercises, are fine.
      'max-len': ['error', { code: 140, ignoreUrls: true, ignorePattern: "^\\s*(\\['|\\{ (name|id): |LIST\\.map)|: 'M" }],
      '@typescript-eslint/no-non-null-assertion': 'error',
      'vue/max-attributes-per-line': ['error', { singleline: 3, multiline: 1 }],
      'vue/singleline-html-element-content-newline': 'off',
      'vue/html-self-closing': ['error', { html: { void: 'always', component: 'always' } }],
      'vue/require-default-prop': 'off',
      'vue/multi-word-component-names': 'off',
    },
  },
  { files: ['tests/**', 'e2e/**'], rules: { 'max-len': 'off', '@typescript-eslint/no-non-null-assertion': 'off' } },
)
