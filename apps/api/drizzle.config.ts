import { defineConfig } from 'drizzle-kit';

// `pnpm --filter @mik/api db:generate` after changing src/db/schema.ts.
// The API applies the generated SQL in ./drizzle at startup, so nobody runs migrations by hand.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
