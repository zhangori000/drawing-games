import { ACCOUNT_LIMITS } from './limits';

export interface StoredPassword {
	readonly hash: string;
	readonly salt: string;
	readonly iterations: number;
}

const encoder = new TextEncoder();

export async function hashPassword(password: string): Promise<StoredPassword> {
	const iterations = ACCOUNT_LIMITS.pbkdf2Iterations;
	const salt = randomBytes(ACCOUNT_LIMITS.saltBytes);
	const derived = await derivePasswordKey(password, salt, iterations);
	return { hash: encodeBase64Url(derived), salt: encodeBase64Url(salt), iterations };
}

/** What an account stores once its owner removed the password (ADR 0015): nothing can match it. */
export const NO_PASSWORD: StoredPassword = Object.freeze({ hash: '', salt: '', iterations: 0 });

export function hasPassword(stored: StoredPassword): boolean {
	return stored.hash.length > 0;
}

export async function verifyPassword(password: string, stored: StoredPassword): Promise<boolean> {
	if (!hasPassword(stored)) {
		// Answers as slowly as a wrong password, so a sign-in does not reveal
		// that this account has no password.
		await spendPasswordCheckTime(password);
		return false;
	}
	const salt = decodeBase64Url(stored.salt);
	const expected = decodeBase64Url(stored.hash);
	if (salt === null || expected === null) return false;
	const actual = await derivePasswordKey(password, salt, stored.iterations);
	return constantTimeEqual(actual, expected);
}

/** True when both are the same stored password (same salt, hash and work), not merely the same secret. */
export function isSameStoredPassword(a: StoredPassword, b: StoredPassword): boolean {
	return a.hash === b.hash && a.salt === b.salt && a.iterations === b.iterations;
}

/** Any fixed salt works: the result is thrown away. */
const SALT_FOR_WORK_THAT_IS_THROWN_AWAY = new Uint8Array(ACCOUNT_LIMITS.saltBytes);

/**
 * Spends the time a real password check takes, so a sign-in for a name that
 * does not exist answers as slowly as a wrong password and does not reveal
 * which usernames exist (review finding 3). Every stored password uses
 * ACCOUNT_LIMITS.pbkdf2Iterations today.
 */
export async function spendPasswordCheckTime(password: string, iterations = ACCOUNT_LIMITS.pbkdf2Iterations): Promise<void> {
	await derivePasswordKey(password, SALT_FOR_WORK_THAT_IS_THROWN_AWAY, iterations);
}

export function createSessionToken(username: string): string {
	return `${username}.${encodeBase64Url(randomBytes(ACCOUNT_LIMITS.tokenRandomBytes))}`;
}

export async function hashSessionToken(token: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
	return encodeHex(new Uint8Array(digest));
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
	if (a.byteLength !== b.byteLength) return false;
	return crypto.subtle.timingSafeEqual(a, b);
}

async function derivePasswordKey(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
	const material = await crypto.subtle.importKey('raw', encoder.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
	const bits = await crypto.subtle.deriveBits(
		{ name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
		material,
		ACCOUNT_LIMITS.derivedKeyBytes * 8,
	);
	return new Uint8Array(bits);
}

function randomBytes(length: number): Uint8Array {
	return crypto.getRandomValues(new Uint8Array(length));
}

/** `byteLength` random bytes as base64url, for ids and challenges. */
export function randomBase64Url(byteLength: number): string {
	return encodeBase64Url(randomBytes(byteLength));
}

export function encodeBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBase64Url(text: string): Uint8Array | null {
	if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
	const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
	try {
		const binary = atob(padded);
		return Uint8Array.from(binary, (char) => char.charCodeAt(0));
	} catch {
		return null;
	}
}

function encodeHex(bytes: Uint8Array): string {
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
