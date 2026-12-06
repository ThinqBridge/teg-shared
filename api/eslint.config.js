import eslint from '@eslint/js'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'
import prettier from 'eslint-config-prettier'
import perfectionist from 'eslint-plugin-perfectionist'

export default defineConfig([
  globalIgnores(['dist', 'node_modules', 'src/prisma/generated']),
  {
    files: ['**/*.{ts,mts}'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      perfectionist.configs['recommended-alphabetical'],
      prettier
    ],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_'
        }
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      'no-console': 'off'
    }
  }
])
