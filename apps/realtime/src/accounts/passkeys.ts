import { cleanDisplayName } from '@drawing-games/game-core';
import {
	MAX_PASSKEY_NICKNAME_LENGTH,
	MAX_PASSKEYS_PER_ACCOUNT,
	PASSKEY_CHALLENGE_TTL_MS,
	type PasskeyAuthenticationCredential,
	type PasskeyRegistrationCredential,
} from '@drawing-games/protocol';
import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
	type PublicKeyCredentialCreationOptionsJSON,
	type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';

import { describeError } from './log';
import type { PasskeyDeviceType, StoredPasskey } from './passkey-store';

/**
 * Passkey ceremonies (ADR 0015), checked by @simplewebauthn/server. Its
 * verification runs in workerd without compatibility flags
 * (test/passkeys-library.test.ts). Every challenge is random, single use and
 * lives five minutes; callers store and take it.
 */

export const PASSKEY_LIMITS = Object.freeze({
	challengeTtlMs: PASSKEY_CHALLENGE_TTL_MS,
	maxPerAccount: MAX_PASSKEYS_PER_ACCOUNT,
	challengeBytes: 32,
	challengeIdBytes: 16,
	userIdBytes: 32,
	passkeyIdBytes: 12,
});

/** ES256 and RS256, the two every platform passkey uses (ADR 0015). */
export const PASSKEY_ALGORITHMS: readonly number[] = Object.freeze([-7, -257]);

/** The name a passkey manager shows next to the username. */
export const RELYING_PARTY_NAME = 'Dual Draw';

export const DEFAULT_PASSKEY_NICKNAME = 'Passkey';

/** The SignInPointer purpose of a usernameless sign-in challenge. */
export const PASSKEY_LOGIN_PURPOSE = 'passkey-login';

/** Which sites a passkey answer may come from: host names (rpIds) and exact addresses (origins). */
export interface PasskeyExpectations {
	readonly rpIds: readonly string[];
	readonly origins: readonly string[];
}

/** What the account hands the Worker to start adding a passkey. */
export interface PasskeyRegistrationStart {
	readonly username: string;
	readonly displayName: string;
	/** The account's random WebAuthn user id, base64url. */
	readonly userId: string;
	readonly challenge: string;
	/** Passkeys the account has, so the browser does not make a second one on the same device. */
	readonly existing: readonly { readonly credentialId: string; readonly transports: readonly string[] }[];
}

export interface RegistrationOptionsInput extends PasskeyRegistrationStart {
	readonly rpId: string;
}

/**
 * Asks for a discoverable passkey (usernameless sign-in needs it), with user
 * verification when the device can do it and no attestation.
 */
export function registrationOptions(input: RegistrationOptionsInput): Promise<PublicKeyCredentialCreationOptionsJSON> {
	return generateRegistrationOptions({
		rpName: RELYING_PARTY_NAME,
		rpID: input.rpId,
		userName: input.username,
		userDisplayName: input.displayName,
		userID: isoBase64URL.toBuffer(input.userId),
		challenge: isoBase64URL.toBuffer(input.challenge),
		timeout: PASSKEY_LIMITS.challengeTtlMs,
		attestationType: 'none',
		excludeCredentials: input.existing.map((passkey) => ({ id: passkey.credentialId, transports: [...passkey.transports] })),
		// A fresh object each time: the library writes into it.
		authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
		supportedAlgorithmIDs: [...PASSKEY_ALGORITHMS],
	});
}

/** Usernameless: no allowCredentials, so the browser offers every passkey it has for this site. */
export function authenticationOptions(rpId: string, challenge: string): Promise<PublicKeyCredentialRequestOptionsJSON> {
	return generateAuthenticationOptions({
		rpID: rpId,
		challenge: isoBase64URL.toBuffer(challenge),
		allowCredentials: [],
		timeout: PASSKEY_LIMITS.challengeTtlMs,
		userVerification: 'preferred',
	});
}

export interface VerifiedRegistration {
	readonly credentialId: string;
	readonly publicKey: string;
	readonly counter: number;
	readonly transports: readonly string[];
	readonly deviceType: PasskeyDeviceType;
	readonly backedUp: boolean;
}

/** Null when the answer does not check out: wrong challenge, site, algorithm or signature. */
export async function verifyRegistration(
	credential: PasskeyRegistrationCredential,
	challenge: string,
	expected: PasskeyExpectations,
): Promise<VerifiedRegistration | null> {
	try {
		const result = await verifyRegistrationResponse({
			response: {
				id: credential.id,
				rawId: credential.rawId,
				type: credential.type,
				response: {
					clientDataJSON: credential.response.clientDataJSON,
					attestationObject: credential.response.attestationObject,
					transports: credential.response.transports ?? [],
				},
				clientExtensionResults: {},
				authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
			},
			expectedChallenge: challenge,
			expectedOrigin: [...expected.origins],
			expectedRPID: [...expected.rpIds],
			requireUserVerification: false,
			supportedAlgorithmIDs: [...PASSKEY_ALGORITHMS],
		});
		if (!result.verified) return null;
		const info = result.registrationInfo;
		// The id the browser names must be the one the authenticator signed for.
		if (info.credential.id !== credential.id) return null;
		return {
			credentialId: info.credential.id,
			publicKey: isoBase64URL.fromBuffer(info.credential.publicKey),
			counter: info.credential.counter,
			transports: credential.response.transports ?? [],
			deviceType: info.credentialDeviceType,
			backedUp: info.credentialBackedUp,
		};
	} catch (error) {
		console.warn('passkeys: registration refused', describeError(error));
		return null;
	}
}

export interface VerifiedSignIn {
	readonly counter: number;
	readonly backedUp: boolean;
}

/**
 * Checks a sign-in against the stored public key. The library also refuses a
 * counter that does not go up, once either side has counted past 0: a cloned
 * authenticator gives itself away that way.
 */
export async function verifySignIn(
	credential: PasskeyAuthenticationCredential,
	stored: StoredPasskey,
	challenge: string,
	expected: PasskeyExpectations,
): Promise<VerifiedSignIn | null> {
	try {
		const result = await verifyAuthenticationResponse({
			response: {
				id: credential.id,
				rawId: credential.rawId,
				type: credential.type,
				response: {
					clientDataJSON: credential.response.clientDataJSON,
					authenticatorData: credential.response.authenticatorData,
					signature: credential.response.signature,
					...(credential.response.userHandle ? { userHandle: credential.response.userHandle } : {}),
				},
				clientExtensionResults: {},
				authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
			},
			expectedChallenge: challenge,
			expectedOrigin: [...expected.origins],
			expectedRPID: [...expected.rpIds],
			credential: {
				id: stored.credentialId,
				publicKey: isoBase64URL.toBuffer(stored.publicKey),
				counter: stored.counter,
				transports: [...stored.transports],
			},
			requireUserVerification: false,
		});
		if (!result.verified) return null;
		return { counter: result.authenticationInfo.newCounter, backedUp: result.authenticationInfo.credentialBackedUp };
	} catch (error) {
		console.warn('passkeys: sign-in refused', describeError(error));
		return null;
	}
}

/** The same rule the library applies, checked again after other calls may have moved the counter. */
export function counterWentBackwards(storedCounter: number, newCounter: number): boolean {
	return (storedCounter > 0 || newCounter > 0) && newCounter <= storedCounter;
}

/** Visible text of at most 40 characters, or "Passkey". */
export function passkeyNickname(raw: unknown): string {
	return cleanDisplayName(raw, MAX_PASSKEY_NICKNAME_LENGTH) ?? DEFAULT_PASSKEY_NICKNAME;
}
