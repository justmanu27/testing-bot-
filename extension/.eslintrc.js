// ESLint configuration for bottest Chrome extension
// Uses @yutengjing/eslint-config-react as base

module.exports = {
    root: true,
    extends: ['@yutengjing/eslint-config-react'],
    parserOptions: {
        project: ['./src/tsconfig.json', './server/tsconfig.json'],
        tsconfigRootDir: __dirname,
    },
    settings: {
        react: {
            version: 'detect',
        },
    },
    rules: {
        // Relax some rules for existing codebase
        '@typescript-eslint/no-explicit-any': 'warn',
        '@typescript-eslint/explicit-function-return-type': 'off',
        '@typescript-eslint/no-non-null-assertion': 'warn',

        // React rules
        'react/react-in-jsx-scope': 'off', // Not needed in React 17+
        'react-hooks/exhaustive-deps': 'warn',

        // Import rules
        'import/order': ['warn', {
            'groups': ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
            'newlines-between': 'always',
            'alphabetize': { order: 'asc', caseInsensitive: true }
        }],

        // General rules
        'no-console': ['warn', { allow: ['warn', 'error'] }],
        'prefer-const': 'warn',
    },
    ignorePatterns: [
        'node_modules/',
        'extension/',
        'dist/',
        '*.js', // Ignore compiled JS files, but not this config
        '!.eslintrc.js',
    ],
};
