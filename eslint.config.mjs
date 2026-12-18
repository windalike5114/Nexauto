import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  {
    ignores: [
      '**/node_modules/**',
      '.next*/**',
      '.artifact-work/**',
      'outputs/**',
      'deliverables/**',
      'dist/**',
      'coverage/**',
      'tmp/**',
      'next-env.d.ts',
    ],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: {
      // Rest destructuring deliberately omits fields from public data and hashes.
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
];

export default config;
