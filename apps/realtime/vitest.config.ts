import { readFileSync } from 'node:fs';

import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

/** The runbook the load alerts link into, so a test can check its headings (read here because tests run in workerd). */
const LIBRARY_SCALING_RUNBOOK = readFileSync(new URL('../../docs/runbooks/library-scaling.md', import.meta.url), 'utf8');

export default defineConfig({
	plugins: [
		cloudflareTest({
			wrangler: { configPath: './wrangler.jsonc' },
			miniflare: {
				bindings: {
					ADMIN_KEY: 'admin-key-used-only-by-the-realtime-tests',
					LIBRARY_SCALING_RUNBOOK,
					// Passkeys are off in wrangler.jsonc until the owner has a custom domain; the tests run them on.
					WEBAUTHN_RP_ID: 'drawing-games.vercel.app',
					WEBAUTHN_ORIGINS: 'https://drawing-games.vercel.app',
				},
			},
		}),
	],
	test: {
		isolate: false,
		maxWorkers: 1,
	},
});
