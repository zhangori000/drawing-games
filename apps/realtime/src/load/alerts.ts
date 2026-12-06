import { configuredValue, type Env } from '../env';
import { describeError } from '../room/log';
import type { LoadTables } from './load-gauge';

/**
 * Private alerts for the owner (ADR 0017), posted to the ALERT_WEBHOOK_URL
 * secret. It is the only outside service the load gauge uses, and it is
 * optional: with the secret unset nothing is sent. Players never see any of
 * this.
 */

export const ALERT_TIMEOUT_MS = 5_000;

/** ntfy shows a longer message as an attachment, and Discord refuses over 2,000 characters. */
export const MAX_ALERT_TEXT_LENGTH = 1_900;

export type AlertLevel = 'test' | 'watch' | 'heads-up' | 'wake-up' | 'critical';

export interface Alert {
	readonly level: AlertLevel;
	readonly title: string;
	readonly body: string;
	/** A full https address to open when the notification is tapped (ntfy's Click header). The body carries it too. */
	readonly click?: string;
}

export type AlertService = 'ntfy' | 'discord' | 'slack' | 'other';

export type AlertDelivery = 'sent' | 'not-configured' | 'failed';

export type AlertFetcher = (url: string, init: RequestInit) => Promise<Response>;

export interface AlertOptions {
	/** The test seam: replaces the network call. */
	readonly fetcher?: AlertFetcher;
	readonly timeoutMs?: number;
}

export interface AlertWebhook {
	readonly url: URL;
	readonly service: AlertService;
}

/** ntfy priorities: wake-up and critical ring through Do Not Disturb settings that allow urgent alerts. */
const NTFY_PRIORITY: Readonly<Record<AlertLevel, string>> = Object.freeze({
	test: 'default',
	watch: 'low',
	'heads-up': 'high',
	'wake-up': 'urgent',
	critical: 'urgent',
});

const DISCORD_HOSTS: ReadonlySet<string> = new Set(['discord.com', 'discordapp.com', 'ptb.discord.com', 'canary.discord.com']);

export function alertService(url: URL): AlertService {
	const host = url.hostname.toLowerCase();
	if (host === 'ntfy.sh') return 'ntfy';
	if (DISCORD_HOSTS.has(host)) return 'discord';
	if (host === 'hooks.slack.com') return 'slack';
	return 'other';
}

/** The configured webhook, or null when the secret is unset or is not an https address. */
export function alertWebhook(env: Pick<Env, 'ALERT_WEBHOOK_URL'>): AlertWebhook | null {
	const value = configuredValue(env.ALERT_WEBHOOK_URL);
	if (value === null) return null;
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return null;
	}
	return url.protocol === 'https:' ? { url, service: alertService(url) } : null;
}

/**
 * An error message with the webhook address taken out. Runtime errors can
 * quote the address they failed on, and its path is the secret part (an ntfy
 * topic, a Discord or Slack token).
 */
export function withoutAddress(text: string, url: URL, configured: string | null = null): string {
	const secrets = [configured, url.href, `${url.host}${url.pathname}`, `${url.pathname}${url.search}`]
		.filter((secret): secret is string => secret !== null && secret.length > 1)
		.sort((left, right) => right.length - left.length);
	let clean = text;
	for (const secret of secrets) clean = clean.split(secret).join('[webhook address]');
	return clean;
}

function clip(text: string, length: number): string {
	return text.length <= length ? text : `${text.slice(0, length - 1)}…`;
}

/** Header values must be plain ASCII; anything else becomes a question mark. */
function headerSafe(text: string): string {
	const ascii = text.replace(/[^\x20-\x7e]/g, '?');
	return ascii.length <= 250 ? ascii : `${ascii.slice(0, 247)}...`;
}

/** The request each service expects. */
export function alertRequest(webhook: AlertWebhook, alert: Alert): RequestInit {
	const title = clip(alert.title, 200);
	const body = clip(alert.body, MAX_ALERT_TEXT_LENGTH);
	switch (webhook.service) {
		case 'ntfy': {
			const headers: Record<string, string> = {
				'Content-Type': 'text/plain; charset=utf-8',
				Title: headerSafe(title),
				Priority: NTFY_PRIORITY[alert.level],
			};
			if (alert.click !== undefined && alert.click.startsWith('https://')) headers.Click = headerSafe(alert.click);
			return { method: 'POST', headers, body };
		}
		case 'discord':
			return {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ content: clip(`**${title}**\n${body}`, MAX_ALERT_TEXT_LENGTH) }),
			};
		case 'slack':
			return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: `*${title}*\n${body}` }) };
		case 'other':
			return {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ level: alert.level, title, body }),
			};
	}
}

/**
 * Posts one alert. Never throws: a failure is a console warning (without the
 * address, which is a secret) and the answer 'failed'.
 */
export async function sendAlert(env: Pick<Env, 'ALERT_WEBHOOK_URL'>, alert: Alert, options: AlertOptions = {}): Promise<AlertDelivery> {
	const webhook = alertWebhook(env);
	if (webhook === null) {
		if (configuredValue(env.ALERT_WEBHOOK_URL) !== null) console.warn('alerts: ALERT_WEBHOOK_URL is not an https address');
		return 'not-configured';
	}
	const fetcher: AlertFetcher = options.fetcher ?? ((url, init) => fetch(url, init));
	const timeoutMs = options.timeoutMs ?? ALERT_TIMEOUT_MS;
	const controller = new AbortController();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timedOut = new Promise<string>((resolve) => {
		timer = setTimeout(() => {
			controller.abort();
			resolve(`no answer within ${timeoutMs} ms`);
		}, timeoutMs);
	});
	// The body is read inside the deadline too, so a stalled answer cannot hold the object open.
	const answered = Promise.resolve()
		.then(() => fetcher(webhook.url.toString(), { ...alertRequest(webhook, alert), signal: controller.signal }))
		.then(async (response) => {
			await response.text().catch(() => '');
			return response.ok ? null : `answered ${response.status}`;
		})
		.catch((error: unknown) => describeError(error).message);
	try {
		const problem = await Promise.race([answered, timedOut]);
		if (problem === null) return 'sent';
		console.warn('alerts: webhook failed', {
			service: webhook.service,
			problem: withoutAddress(problem, webhook.url, configuredValue(env.ALERT_WEBHOOK_URL)),
		});
		return 'failed';
	} finally {
		if (timer !== undefined) clearTimeout(timer);
	}
}

/**
 * After a failed send an alert waits this long before it is tried again,
 * instead of its full cooldown (an hour for load, a day for the free plan),
 * so one webhook hiccup does not hide a real problem (decision h, ADR 0017).
 */
export const FAILED_ALERT_RETRY_MS = 5 * 60 * 1_000;

/** After a failed read of the stored cooldowns, the next try waits this long. */
export const COOLDOWN_READ_RETRY_MS = 60 * 1_000;

/** The key that holds an alert back for a few minutes after its send failed. */
export function failedAlertKey(key: string): string {
	return `failed:${key}`;
}

/**
 * When each alert was last sent, kept in the object's storage so a restart
 * does not send it again. The stored rows are read once per object lifetime,
 * but only a read that worked is kept: after a failed one the next check reads
 * again, so a passing storage error cannot make old alerts look unsent for
 * the rest of the object's life. Each alert writes one row; a failed send
 * writes two more.
 */
export class AlertCooldowns {
	/** What this lifetime recorded, which wins over storage. Null: recorded as never sent. */
	private readonly recorded = new Map<string, number | null>();
	private stored: ReadonlyMap<string, number> | null = null;
	private readFailedAtMs: number | null = null;

	constructor(private readonly tables: LoadTables) {}

	lastSentMs(key: string, nowMs: number = Date.now()): number | null {
		if (this.recorded.has(key)) return this.recorded.get(key) ?? null;
		return this.storedCooldowns(nowMs).get(key) ?? null;
	}

	/** True for FAILED_ALERT_RETRY_MS after a send of this alert failed. */
	retryHeldBack(key: string, nowMs: number): boolean {
		const failedAtMs = this.lastSentMs(failedAlertKey(key), nowMs);
		return failedAtMs !== null && nowMs >= failedAtMs && nowMs - failedAtMs < FAILED_ALERT_RETRY_MS;
	}

	record(key: string, nowMs: number): void {
		this.write(key, nowMs);
	}

	/**
	 * Records the alert as sent before sending it, so a second check cannot
	 * send it again while the first is on its way. When the send fails, puts
	 * the cooldown back as it was and holds the alert back for
	 * FAILED_ALERT_RETRY_MS only. Never rejects.
	 */
	async send(key: string, nowMs: number, deliver: () => Promise<AlertDelivery>): Promise<AlertDelivery> {
		const previousMs = this.lastSentMs(key, nowMs);
		this.write(key, nowMs);
		const delivery = await deliver().catch((): AlertDelivery => 'failed');
		if (delivery === 'failed') {
			this.write(key, previousMs);
			this.write(failedAlertKey(key), nowMs);
		}
		return delivery;
	}

	private write(key: string, sentAtMs: number | null): void {
		this.recorded.set(key, sentAtMs);
		const sql = this.tables.sql;
		if (sql === null) return;
		try {
			if (!this.tables.ready()) throw new Error('the load tables are not there');
			if (sentAtMs === null) {
				sql.exec(`DELETE FROM alert_cooldowns WHERE alert_key = ?`, key);
			} else {
				sql.exec(
					`INSERT INTO alert_cooldowns (alert_key, sent_at_ms) VALUES (?, ?)
					 ON CONFLICT (alert_key) DO UPDATE SET sent_at_ms = excluded.sent_at_ms`,
					key,
					sentAtMs,
				);
			}
		} catch (error) {
			console.warn('alerts: could not store a cooldown', describeError(error));
		}
	}

	private storedCooldowns(nowMs: number): ReadonlyMap<string, number> {
		if (this.stored !== null) return this.stored;
		const sql = this.tables.sql;
		if (sql === null) {
			this.stored = new Map();
			return this.stored;
		}
		const failedAtMs = this.readFailedAtMs;
		if (failedAtMs !== null && nowMs >= failedAtMs && nowMs - failedAtMs < COOLDOWN_READ_RETRY_MS) return new Map();
		try {
			if (!this.tables.ready()) throw new Error('the load tables are not there');
			const stored = new Map<string, number>();
			for (const row of sql.exec<{ alert_key: string; sent_at_ms: number }>(`SELECT alert_key, sent_at_ms FROM alert_cooldowns`)) {
				stored.set(String(row.alert_key), Number(row.sent_at_ms));
			}
			this.stored = stored;
			this.readFailedAtMs = null;
			return stored;
		} catch (error) {
			// Not kept: memory still holds back what this lifetime sent, and the read is tried again.
			console.warn('alerts: could not read cooldowns', describeError(error));
			this.readFailedAtMs = nowMs;
			return new Map();
		}
	}
}
