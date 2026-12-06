import { describe, expect, it } from 'vitest';

import { addPasskey, security } from './accounts/passkey-helpers';
import { call, PASSWORD, signup, uniqueUsername } from './accounts/helpers';
import { createTestAuthenticator } from './accounts/test-authenticator';

/**
 * Two removals sent at once must not both pass the "keep one way to sign in"
 * rule on numbers read before the other one was saved.
 */
describe('removing sign-in methods at the same time', () => {
	it('never takes away both the password and the last passkey', async () => {
		for (let round = 0; round < 5; round += 1) {
			const { token } = await signup(uniqueUsername('pkrace'));
			const [passkey] = (await addPasskey(token, await createTestAuthenticator())).passkeys;
			if (passkey === undefined) throw new Error('the passkey should be listed');

			const answers = await Promise.all([
				call('DELETE', '/accounts/me/password', { token, body: { currentPassword: PASSWORD } }),
				call('DELETE', `/accounts/passkeys/${passkey.id}`, { token }),
			]);
			expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
			const { methods } = await security(token);
			expect(methods.password || methods.passkeys > 0).toBe(true);
		}
	});

	it('never takes away both passkeys of an account with no password', async () => {
		for (let round = 0; round < 5; round += 1) {
			const { token } = await signup(uniqueUsername('pkrace2'));
			await addPasskey(token, await createTestAuthenticator());
			const { passkeys } = await addPasskey(token, await createTestAuthenticator());
			expect((await call('DELETE', '/accounts/me/password', { token, body: { currentPassword: PASSWORD } })).status).toBe(200);

			const answers = await Promise.all(passkeys.map((passkey) => call('DELETE', `/accounts/passkeys/${passkey.id}`, { token })));
			expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
			expect((await security(token)).methods).toEqual({ password: false, passkeys: 1, google: false });
		}
	});
});
