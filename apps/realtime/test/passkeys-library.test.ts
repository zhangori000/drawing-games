import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { describe, expect, it } from 'vitest';

import { createTestAuthenticator } from './accounts/test-authenticator';

/**
 * ADR 0015 adopts @simplewebauthn/server only if its verification runs in
 * workerd. This file runs the library's whole registration and sign-in round
 * inside the Worker test pool, with no compatibility flags.
 */
const SITE = { rpId: 'drawing-games.vercel.app', origin: 'https://drawing-games.vercel.app' };

describe('@simplewebauthn/server inside workerd', () => {
	it('registers a passkey and verifies a sign-in with it', async () => {
		const authenticator = await createTestAuthenticator();
		const userID = crypto.getRandomValues(new Uint8Array(32));
		const registration = await generateRegistrationOptions({
			rpName: 'Dual Draw',
			rpID: SITE.rpId,
			userName: 'mina',
			userID,
			attestationType: 'none',
			authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
			supportedAlgorithmIDs: [-7, -257],
		});
		expect(registration.pubKeyCredParams.map((param) => param.alg)).toEqual([-7, -257]);
		expect(registration.authenticatorSelection?.requireResidentKey).toBe(true);

		const attestation = await authenticator.register({ ...SITE, challenge: registration.challenge });
		const registered = await verifyRegistrationResponse({
			response: attestation,
			expectedChallenge: registration.challenge,
			expectedOrigin: SITE.origin,
			expectedRPID: SITE.rpId,
			requireUserVerification: false,
			supportedAlgorithmIDs: [-7, -257],
		});
		expect(registered.verified).toBe(true);
		if (!registered.verified) return;
		expect(registered.registrationInfo.credential.id).toBe(authenticator.credentialId);
		expect(registered.registrationInfo.credentialDeviceType).toBe('multiDevice');
		expect(registered.registrationInfo.credentialBackedUp).toBe(true);

		const signIn = await generateAuthenticationOptions({ rpID: SITE.rpId, allowCredentials: [], userVerification: 'preferred' });
		const assertion = await authenticator.signIn({ ...SITE, challenge: signIn.challenge, counter: 1, userHandle: registration.user.id });
		const verified = await verifyAuthenticationResponse({
			response: assertion,
			expectedChallenge: signIn.challenge,
			expectedOrigin: SITE.origin,
			expectedRPID: SITE.rpId,
			credential: registered.registrationInfo.credential,
			requireUserVerification: false,
		});
		expect(verified.verified).toBe(true);
		expect(verified.authenticationInfo.newCounter).toBe(1);
	});

	it('refuses a signature made by a different key', async () => {
		const owner = await createTestAuthenticator();
		const stranger = await createTestAuthenticator();
		const registration = await generateRegistrationOptions({ rpName: 'Dual Draw', rpID: SITE.rpId, userName: 'mina' });
		const registered = await verifyRegistrationResponse({
			response: await owner.register({ ...SITE, challenge: registration.challenge }),
			expectedChallenge: registration.challenge,
			expectedOrigin: SITE.origin,
			expectedRPID: SITE.rpId,
		});
		if (!registered.verified) throw new Error('registration should verify');
		const signIn = await generateAuthenticationOptions({ rpID: SITE.rpId });
		const forged = await stranger.signIn({
			...SITE,
			challenge: signIn.challenge,
			counter: 1,
			userHandle: null,
			claimCredentialId: owner.credentialId,
		});
		const verified = await verifyAuthenticationResponse({
			response: forged,
			expectedChallenge: signIn.challenge,
			expectedOrigin: SITE.origin,
			expectedRPID: SITE.rpId,
			credential: registered.registrationInfo.credential,
		});
		expect(verified.verified).toBe(false);
	});
});
