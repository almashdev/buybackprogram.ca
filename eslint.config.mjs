import next from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';

const config = [
  { ignores: ['public/live-map/**', 'public/vendor/**', '.next/**', 'node_modules/**', 'packages/**', 'apps/**', 'next-env.d.ts', 'emails/out/**'] },
  ...next,
  ...ts,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }], 'react/no-unescaped-entities': 'off', 'import/no-anonymous-default-export': 'off' } }
];
export default config;
