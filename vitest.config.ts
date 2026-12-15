import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    coverage: {
      // Without `include`, files that no test imports are left out of the report.
      include: ['src/**/*.ts'],
      exclude: ['src/main.ts', '**/*.module.ts', '**/*.d.ts', '**/*.spec.ts'],
      // No branch threshold: emitDecoratorMetadata adds a ternary per injected
      // class that can never be fully covered.
      thresholds: { lines: 80, functions: 80, statements: 80 },
    },
  },
});
