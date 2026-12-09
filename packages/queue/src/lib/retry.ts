import { logger } from "@repo/logs";

function intEnv(name: string, fallback: number): number {
	const raw = process.env[name]?.trim();
	if (!raw) return fallback;
	const n = Number(raw);
	return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function syncRetryBaseMs(): number {
	return intEnv("AHC_SYNC_RETRY_BASE_MS", 5_000);
}

export function syncRetryMaxMs(): number {
	return intEnv("AHC_SYNC_RETRY_MAX_MS", 120_000);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Retry an async operation until it succeeds.
 * Exponential backoff with jitter, capped by AHC_SYNC_RETRY_MAX_MS.
 */
export async function retryUntilSuccess<T>(
	label: string,
	fn: () => Promise<T>,
	onAttempt?: (info: {
		attempt: number;
		error: string;
		delayMs: number;
	}) => Promise<void> | void,
): Promise<T> {
	const base = syncRetryBaseMs();
	const maxDelay = syncRetryMaxMs();
	let attempt = 0;

	for (;;) {
		attempt += 1;
		try {
			const result = await fn();
			if (attempt > 1) {
				logger.success(`[retry] ${label} succeeded on attempt ${attempt}`);
			}
			return result;
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			const exp = Math.min(maxDelay, base * 2 ** Math.min(attempt - 1, 8));
			const jitter = Math.floor(Math.random() * Math.min(1_000, exp * 0.2));
			const delayMs = Math.min(maxDelay, exp + jitter);

			logger.warn(
				`[retry] ${label} attempt ${attempt} failed: ${message} — retrying in ${delayMs}ms`,
			);
			await onAttempt?.({ attempt, error: message, delayMs });
			await sleep(delayMs);
		}
	}
}
