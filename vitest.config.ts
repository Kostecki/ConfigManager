import { defineConfig } from "vitest/config";

// Separate from vite.config.ts: the React Router plugin isn't needed for tests
export default defineConfig({
	resolve: { tsconfigPaths: true },
	test: {
		env: {
			// Each test file gets a fresh in-memory database with all migrations applied
			DATABASE_PATH: ":memory:",
			MIGRATIONS_PATH: "app/database/migrations",
		},
	},
});
