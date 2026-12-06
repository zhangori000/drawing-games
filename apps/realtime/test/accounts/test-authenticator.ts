import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { isoBase64URL, isoCBOR } from '@simplewebauthn/server/helpers';

/**
 * A software passkey for tests: an ES256 key made with WebCrypto, and the
 * attestation and assertion a browser would send, built by hand the way the
 * WebAuthn standard lays them out. Nothing here talks to a real authenticator.
 */

const encoder = new TextEncoder();

const FLAG_USER_PRESENT = 0x01;
const FLAG_USER_VERIFIED = 0x04;
const FLAG_BACKUP_ELIGIBLE = 0x08;
const FLAG_BACKED_UP = 0x10;
const FLAG_ATTESTED_CREDENTIAL_DATA = 0x40;

const COSE_KEY_TYPE_EC2 = 2;
const COSE_ALG_ES256 = -7;
const COSE_CURVE_P256 = 1;

export interface CeremonySite {
	readonly origin: string;
	readonly rpId: string;
}

export interface RegisterOptions extends CeremonySite {
	readonly challenge: string;
	/** Defaults to a synced passkey: backup eligible and backed up. */
	readonly backedUp?: boolean;
	readonly userVerified?: boolean;
	readonly transports?: readonly string[];
	readonly counter?: number;
	/** Attests this authenticator's own credential but names another id in the answer. */
	readonly claimCredentialId?: string;
}

export interface SignInOptions extends CeremonySite {
	readonly challenge: string;
	readonly counter: number;
	/** The account's WebAuthn user id, base64url. Null leaves it out. */
	readonly userHandle: string | null;
	readonly userVerified?: boolean;
	/** Signs with this authenticator's key but claims another credential id. */
	readonly claimCredentialId?: string;
}

export interface TestAuthenticator {
	readonly credentialId: string;
	register(options: RegisterOptions): Promise<RegistrationResponseJSON>;
	signIn(options: SignInOptions): Promise<AuthenticationResponseJSON>;
}

export async function createTestAuthenticator(): Promise<TestAuthenticator> {
	const keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
	const jwk = (await crypto.subtle.exportKey('jwk', keys.publicKey)) as JsonWebKey;
	const credentialIdBytes = crypto.getRandomValues(new Uint8Array(32));
	const credentialId = isoBase64URL.fromBuffer(credentialIdBytes);
	const cosePublicKey = isoCBOR.encode(
		new Map<number, number | Uint8Array>([
			[1, COSE_KEY_TYPE_EC2],
			[3, COSE_ALG_ES256],
			[-1, COSE_CURVE_P256],
			[-2, isoBase64URL.toBuffer(jwk.x ?? '')],
			[-3, isoBase64URL.toBuffer(jwk.y ?? '')],
		]),
	);

	return {
		credentialId,
		async register(options) {
			const clientDataJSON = clientData('webauthn.create', options);
			const flags =
				FLAG_USER_PRESENT |
				(options.userVerified === false ? 0 : FLAG_USER_VERIFIED) |
				FLAG_ATTESTED_CREDENTIAL_DATA |
				(options.backedUp === false ? 0 : FLAG_BACKUP_ELIGIBLE | FLAG_BACKED_UP);
			const authData = concat(
				await sha256(encoder.encode(options.rpId)),
				Uint8Array.of(flags),
				uint32(options.counter ?? 0),
				new Uint8Array(16),
				uint16(credentialIdBytes.length),
				credentialIdBytes,
				cosePublicKey,
			);
			const attestationObject = isoCBOR.encode(
				new Map<string, string | Uint8Array | Map<string, never>>([
					['fmt', 'none'],
					['attStmt', new Map()],
					['authData', authData],
				]),
			);
			const id = options.claimCredentialId ?? credentialId;
			return {
				id,
				rawId: id,
				type: 'public-key',
				response: {
					clientDataJSON: isoBase64URL.fromBuffer(clientDataJSON),
					attestationObject: isoBase64URL.fromBuffer(attestationObject),
					transports: [...(options.transports ?? ['internal', 'hybrid'])] as RegistrationResponseJSON['response']['transports'],
				},
				authenticatorAttachment: 'platform',
				clientExtensionResults: { credProps: { rk: true } },
			};
		},
		async signIn(options) {
			const clientDataJSON = clientData('webauthn.get', options);
			const flags = FLAG_USER_PRESENT | (options.userVerified === false ? 0 : FLAG_USER_VERIFIED) | FLAG_BACKUP_ELIGIBLE | FLAG_BACKED_UP;
			const authData = concat(await sha256(encoder.encode(options.rpId)), Uint8Array.of(flags), uint32(options.counter));
			const signed = concat(authData, await sha256(clientDataJSON));
			const rawSignature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, signed));
			const id = options.claimCredentialId ?? credentialId;
			return {
				id,
				rawId: id,
				type: 'public-key',
				response: {
					clientDataJSON: isoBase64URL.fromBuffer(clientDataJSON),
					authenticatorData: isoBase64URL.fromBuffer(authData),
					signature: isoBase64URL.fromBuffer(derSignature(rawSignature)),
					...(options.userHandle === null ? {} : { userHandle: options.userHandle }),
				},
				authenticatorAttachment: 'platform',
				clientExtensionResults: {},
			};
		},
	};
}

function clientData(type: 'webauthn.create' | 'webauthn.get', options: CeremonySite & { readonly challenge: string }): Uint8Array {
	return encoder.encode(JSON.stringify({ type, challenge: options.challenge, origin: options.origin, crossOrigin: false }));
}

async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
	return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

function concat(...parts: readonly Uint8Array[]): Uint8Array {
	const out = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
	let offset = 0;
	for (const part of parts) {
		out.set(part, offset);
		offset += part.length;
	}
	return out;
}

function uint16(value: number): Uint8Array {
	return Uint8Array.of((value >> 8) & 0xff, value & 0xff);
}

function uint32(value: number): Uint8Array {
	return Uint8Array.of((value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff);
}

/** WebCrypto signs ECDSA as r || s; WebAuthn sends the DER (ASN.1) form. */
function derSignature(raw: Uint8Array): Uint8Array {
	const half = raw.length / 2;
	const r = derInteger(raw.slice(0, half));
	const s = derInteger(raw.slice(half));
	return concat(Uint8Array.of(0x30, r.length + s.length), r, s);
}

function derInteger(bytes: Uint8Array): Uint8Array {
	let start = 0;
	while (start < bytes.length - 1 && bytes[start] === 0) start += 1;
	const trimmed = bytes.slice(start);
	const value = (trimmed[0] ?? 0) & 0x80 ? concat(Uint8Array.of(0), trimmed) : trimmed;
	return concat(Uint8Array.of(0x02, value.length), value);
}
