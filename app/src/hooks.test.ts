import { expect, test, vi } from 'vitest';
import { reroute } from './hooks';

const guid = '6f3b6b0c-52a4-4f0e-9d1b-2f1d2c7f7a10';

// Reroutes the given pathname on a host that resolves the given slugs.
function rerouteWith(slugs: Record<string, string>, pathname: string) {
	const url = new URL(pathname, 'http://localhost');
	const fetch = vi.fn(async () => Response.json({ [url.hostname]: slugs }));
	return reroute({ fetch, url });
}

test('a slug is replaced with the guid it stands for', async () => {
	expect(await rerouteWith({ unit: guid }, '/unit/all/page')).toBe(`/${guid}/all/page`);
});

test.each(['/mcp', '/spatial-feature'])(
	'a slug does not take over the route %s',
	async (pathname) => {
		const [, slug] = pathname.split('/');
		expect(await rerouteWith({ [slug]: guid }, pathname)).toBeUndefined();
	}
);
