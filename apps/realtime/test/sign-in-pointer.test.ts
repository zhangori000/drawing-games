import { env, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it, vi } from 'vitest';

import type { Env } from '../src/env';
import {
	SIGN_IN_POINTER_LIMITS,
	SIGN_IN_POINTER_USAGE_FLUSH_DELAY_MS,
	signInPointer,
	signInPointerName,
	type SignInPointerKind,
} from '../src/sign-in/sign-in-pointer';
import { ACTIVE_GAP_CAP_MS, NO_USAGE, utcDay, type UsageCounts } from '../src/usage/tally';
import { USAGE_METER_NAME, createUsageSchema, readUsageDays } from '../src/usage/usage-meter';

const bindings = env as unknown as Env;

function pointer(kind: SignInPointerKind, key = crypto.randomUUID()) {
	return signInPointer(bindings, kind, key);
}

function account(): string {
	return `player_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function storedDay(day: string): Promise<UsageCounts> {
	return runInDurableObject(env.USAGE.getByName(USAGE_METER_NAME), (_meter, state) => {
		createUsageSchema(state.storage.sql);
		return readUsageDays(state.storage.sql, day, day)[0]?.counts ?? NO_USAGE;
	});
}

/** What the object keeps on disk: stored keys, and an alarm it should never plan. */
function leftBehind(stub: ReturnType<typeof pointer>) {
	return runInDurableObject(stub, async (_instance, state) => ({
		keys: [...state.storage.kv.list()].map(([key]) => key),
		alarm: await state.storage.getAlarm(),
	}));
}

describe('sign-in pointer names', () => {
	it('puts the kind in front of the key', () => {
		expect(signInPointerName('google', '1234567890')).toBe('google:1234567890');
		expect(signInPointerName('passkey', 'cred-id_AbC')).toBe('passkey:cred-id_AbC');
		expect(signInPointerName('key', 'k')).toBe('key:k');
	});

	it('refuses an empty or oversized key', () => {
		expect(() => signInPointerName('google', '')).toThrow(TypeError);
		expect(() => signInPointerName('passkey', 'x'.repeat(SIGN_IN_POINTER_LIMITS.maxKeyLength + 1))).toThrow(TypeError);
		expect(signInPointerName('passkey', 'x'.repeat(SIGN_IN_POINTER_LIMITS.maxKeyLength))).toHaveLength(
			'passkey:'.length + SIGN_IN_POINTER_LIMITS.maxKeyLength,
		);
	});

	it('keeps the same key under different kinds apart', async () => {
		const key = crypto.randomUUID();
		const owner = account();
		expect(await pointer('google', key).link(owner)).toBe('linked');
		expect(await pointer('passkey', key).lookup()).toBeNull();
		expect(await pointer('google', key).lookup()).toBe(owner);
	});
});

describe('SignInPointer links', () => {
	it('links once, repeats calmly for the same account, and refuses another account', async () => {
		const stub = pointer('google');
		const owner = account();
		expect(await stub.lookup()).toBeNull();
		expect(await stub.link(owner)).toBe('linked');
		expect(await stub.link(owner)).toBe('already-linked');
		expect(await stub.link(account())).toBe('linked-elsewhere');
		expect(await stub.lookup()).toBe(owner);
	});

	it('writes nothing when looking up a key nobody linked', async () => {
		const stub = pointer('passkey');
		expect(await stub.lookup()).toBeNull();
		expect(await leftBehind(stub)).toEqual({ keys: [], alarm: null });
	});

	it('unlinks only for the account it points at, and then leaves nothing behind', async () => {
		const stub = pointer('passkey');
		const owner = account();
		await stub.link(owner);
		expect(await stub.unlink(account())).toBe(false);
		expect(await stub.lookup()).toBe(owner);
		expect(await stub.unlink(owner)).toBe(true);
		expect(await stub.lookup()).toBeNull();
		expect(await leftBehind(stub)).toEqual({ keys: [], alarm: null });
		expect(await stub.unlink(owner)).toBe(false);

		const next = account();
		expect(await stub.link(next)).toBe('linked');
		expect(await stub.lookup()).toBe(next);
	});

	it('sends its usage within a second or so, counting the wait as active time', async () => {
		const day = utcDay(Date.now());
		const before = await storedDay(day);
		const stub = pointer('google');
		expect(await stub.link(account())).toBe('linked');
		const meterState = () =>
			runInDurableObject(stub, (instance) => ({ pending: instance['usage'].pending().length, planned: instance['usageFlushPlanned'] }));
		expect(await meterState()).toEqual({ pending: 1, planned: true });

		await vi.waitFor(async () => expect(await meterState()).toEqual({ pending: 0, planned: false }), {
			timeout: SIGN_IN_POINTER_USAGE_FLUSH_DELAY_MS * 4,
		});
		await vi.waitFor(async () => {
			const after = await storedDay(day);
			expect(after.rowsWritten - before.rowsWritten).toBeGreaterThanOrEqual(1);
			expect(after.activeMs - before.activeMs).toBeGreaterThanOrEqual(ACTIVE_GAP_CAP_MS + SIGN_IN_POINTER_USAGE_FLUSH_DELAY_MS);
		});
	});

	it('sends no usage for a lookup that finds nothing, which the Worker counts itself (security finding LD3)', async () => {
		const meterState = (stub: ReturnType<typeof pointer>) =>
			runInDurableObject(stub, (instance) => ({ pending: instance['usage'].pending().length, planned: instance['usageFlushPlanned'] }));
		const missing = pointer('passkey');
		expect(await missing.lookup()).toBeNull();
		// Counted here, but never sent: no UsageMeter call and no usage row for a made-up passkey.
		expect(await meterState(missing)).toEqual({ pending: 1, planned: false });
		expect(await missing.unlink(account())).toBe(false);
		expect((await meterState(missing)).planned).toBe(false);

		const found = pointer('passkey');
		await runInDurableObject(found, (_instance, state) => {
			state.storage.kv.put('pointer', { accountId: account(), linkedAtMs: Date.now() });
		});
		expect(await found.lookup()).not.toBeNull();
		expect((await meterState(found)).planned).toBe(true);
	});

	it('refuses an empty or oversized account id', async () => {
		const stub = pointer('google');
		await runInDurableObject(stub, async (instance) => {
			await expect(instance.link('')).rejects.toThrow(TypeError);
			await expect(instance.link('x'.repeat(SIGN_IN_POINTER_LIMITS.maxAccountIdLength + 1))).rejects.toThrow(TypeError);
		});
		expect(await stub.lookup()).toBeNull();
	});
});
