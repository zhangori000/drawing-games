import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		cloudflareTest({
			wrangler: { configPath: './wrangler.jsonc' },
			miniflare: { bindings: { ADMIN_KEY: 'admin-key-used-only-by-tests' } },
		}),
	],
	test: {
		isolate: false,
		maxWorkers: 1,
	},
});
