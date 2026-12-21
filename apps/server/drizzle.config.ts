// Config for drizzle-kit, which turns src/db/schema.ts into SQL migrations (`pnpm db:generate`).
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
    dialect: 'postgresql',
    schema: './src/db/schema.ts',
    out: './drizzle',
});
