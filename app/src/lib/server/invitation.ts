import type { DatabasePool } from 'slonik';
import { env } from '$env/dynamic/public';
import type { User } from '$lib/models';
import { createOrUpdateUser, createUser, getManyOrganizationContainers } from '$lib/server/db';
import { sendVerificationEmail } from '$lib/server/email';
import { createUser as createKeycloakUser, findUserByEmail } from '$lib/server/keycloak';

/**
 * Returns the user registered with the email address. An address without an
 * account gets one, and an email that asks the person to sign up.
 */
export async function findOrInviteUser(
	pool: Pick<DatabasePool, 'connect'>,
	email: string
): Promise<User> {
	try {
		const { firstName, id, lastName } = await findUserByEmail(email);
		return await pool.connect(
			createOrUpdateUser(
				{
					family_name: lastName?.trim() ?? '',
					given_name: firstName?.trim() ?? '',
					guid: id,
					realm: env.PUBLIC_KC_REALM ?? '',
					settings: {}
				},
				true
			)
		);
	} catch {
		const subject = await createKeycloakUser(email);
		const user = await pool.connect(
			createUser({
				family_name: '',
				given_name: '',
				guid: subject,
				realm: env.PUBLIC_KC_REALM ?? '',
				settings: {}
			})
		);

		const organizations = await pool.connect(
			getManyOrganizationContainers({ default: true }, 'alpha')
		);

		const signupURL = `${env.PUBLIC_BASE_URL}/${organizations[0].guid}?signup=${user.guid}`;
		await sendVerificationEmail(email, signupURL);

		return user;
	}
}
