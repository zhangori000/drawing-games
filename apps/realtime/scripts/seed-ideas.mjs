// Puts a few example ideas, likes and one status into a LOCAL idea board so
// the pages have something to show. Usage: node apps/realtime/scripts/seed-ideas.mjs [baseUrl]
// It refuses any address that is not this computer. Statuses need DEV_TOOLS on.

const base = (process.argv[2] ?? 'http://localhost:8787').replace(/\/+$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) {
	console.error('This script only seeds a local worker, for example http://localhost:8787');
	process.exit(1);
}

const IDEAS = [
	{
		title: 'Let teams pick their own name',
		details: 'Team 1 and Team 2 are fine, but our friend group wants to be the Raccoons.',
		topic: 'rooms',
		likes: 9,
		status: 'planned',
		note: 'Yes. Coming after community word packs.',
	},
	{ title: 'Custom team names', details: 'Let the host rename Team 1 and Team 2 before the match starts.', topic: 'rooms', likes: 4 },
	{ title: 'A thicker eraser', details: 'The eraser is too thin on a phone. Two sizes would be enough.', topic: 'drawing', likes: 7 },
	{
		title: 'Show the definition after every round',
		details: 'For study packs, keep the definition on screen a little longer so we can read it.',
		topic: 'words',
		likes: 6,
	},
	{
		title: 'A mode where one person draws for both teams',
		details: 'One neutral drawer, both teams guess the same drawing.',
		topic: 'modes',
		likes: 3,
	},
	{
		title: 'Keep my word packs when I change phones',
		details: 'Sign in and see the same folders everywhere.',
		topic: 'accounts',
		likes: 5,
	},
	{ title: 'Undo more than one stroke', details: 'Tapping undo a few times should keep going back.', topic: 'drawing', likes: 2 },
];

const id = (index) => `seed-idea-${String(index).padStart(6, '0')}`;
const device = (index) => `seed-idea-device-${String(index).padStart(4, '0')}`;
const send = (path, method, deviceId, body) =>
	fetch(`${base}${path}`, {
		method,
		headers: { 'Content-Type': 'application/json', 'X-Device': deviceId },
		body: JSON.stringify(body),
	});

for (const [index, idea] of IDEAS.entries()) {
	const posted = await send('/ideas', 'POST', device(index), {
		id: id(index),
		title: idea.title,
		details: idea.details,
		topic: idea.topic,
		showName: false,
	});
	let liked = 0;
	for (let fan = 0; fan < idea.likes; fan += 1) {
		const response = await send(`/ideas/${id(index)}/like`, 'PUT', device(100 + fan), { liked: true });
		if (response.ok) liked += 1;
	}
	let status = '';
	if (idea.status) {
		const response = await send(`/ideas/${id(index)}/status`, 'PUT', device(index), { status: idea.status, note: idea.note });
		status = response.ok ? ` · ${idea.status}` : ` · status not set (${response.status})`;
	}
	console.log(`${posted.ok ? 'posted' : `skipped (${posted.status})`}: ${idea.title} · ${liked} likes${status}`);
}
