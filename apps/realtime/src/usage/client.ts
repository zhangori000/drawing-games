import type { Env } from '../env';
import { describeError } from '../room/log';
import type { DayUsage } from './tally';
import { USAGE_METER_NAME, type UsageMeter } from './usage-meter';

export function usageMeter(env: Env): DurableObjectStub<UsageMeter> {
	return env.USAGE.getByName(USAGE_METER_NAME);
}

export async function reportUsage(env: Env, report: readonly DayUsage[]): Promise<void> {
	if (report.length === 0) return;
	try {
		await usageMeter(env).add(report);
	} catch (error) {
		console.warn('usage: report failed', describeError(error));
	}
}
