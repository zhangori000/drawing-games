import { expect, vi } from 'vitest';

export interface HeldPasswordCheck {
	/** Settles once the held check has started inside the account object. */
	readonly reached: () => Promise<void>;
	readonly release: () => void;
}

/**
 * Holds the next PBKDF2 run until released. The account object takes other
 * calls while a password check is running, so this lines up a race there.
 * The test polls a flag rather than awaiting a promise settled inside the
 * account object, which would carry that object's I/O context into the test.
 */
export function holdNextPasswordCheck(): HeldPasswordCheck {
	const original = crypto.subtle.deriveBits.bind(crypto.subtle);
	let release = (): void => undefined;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	let held = false;
	vi.spyOn(crypto.subtle, 'deriveBits').mockImplementation(async (...args: Parameters<SubtleCrypto['deriveBits']>) => {
		if (!held) {
			held = true;
			await gate;
		}
		return original(...args);
	});
	return { reached: () => vi.waitFor(() => expect(held).toBe(true)), release };
}
