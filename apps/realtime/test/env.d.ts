declare module 'cloudflare:workers' {
	interface ProvidedEnv extends Env {
		/** docs/runbooks/library-scaling.md, given to the tests by vitest.config.ts. */
		readonly LIBRARY_SCALING_RUNBOOK: string;
	}
}
