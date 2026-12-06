/** The production web app's address, the only browser origin wrangler.jsonc allows. */
export const WEB_APP_ORIGIN = 'https://drawing-games.vercel.app';

/** Headers a browser on the web app sends with a JSON body. */
export const FROM_WEB_APP_AS_JSON: Readonly<Record<string, string>> = Object.freeze({
	Origin: WEB_APP_ORIGIN,
	'Content-Type': 'application/json',
});
