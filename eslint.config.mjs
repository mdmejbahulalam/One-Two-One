import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import tseslint from 'typescript-eslint';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['**/*.ts', '**/*.tsx'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': 'allow-with-description', 'ts-expect-error': 'allow-with-description' },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // The service-role client may only be imported from server-only modules in the
  // allowed places (cron, webhooks, export/deletion, audit, rate limits). See ARCHITECTURE.md.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: [
      'src/lib/supabase/admin.ts',
      'src/app/api/cron/**',
      'src/app/api/webhooks/**',
      'src/features/workspace/data-rights/**',
      // Portal invitations: create the contact's auth user and a one-time sign-in link.
      'src/features/workspace/invitations/**',
      'src/lib/env.ts',
      'src/lib/env.test.ts',
      // Server-only tables with no user grants (append-only audit, rate-limit counters).
      'src/lib/audit.ts',
      'src/lib/adapters/ratelimit/index.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/lib/supabase/admin',
              message:
                'Service-role client is restricted. See docs/ARCHITECTURE.md (service role).',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='SUPABASE_SERVICE_ROLE_KEY']",
          message: 'Read the service-role key only through src/lib/supabase/admin.ts.',
        },
      ],
    },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'src/lib/supabase/types.ts',
    'supabase/**',
    'scripts/**',
    'playwright-report/**',
    'test-results/**',
    'coverage/**',
    '*.config.*',
  ]),
]);

export default eslintConfig;
