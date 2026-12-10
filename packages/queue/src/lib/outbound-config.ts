function intEnv(name: string, fallback: number): number {
	const raw = process.env[name]?.trim();
	if (!raw) return fallback;
	const n = Number(raw);
	return Number.isFinite(n) && n > 0 ? n : fallback;
}

function requireEnv(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) {
		throw new Error(`Missing required env var ${name}`);
	}
	return value;
}

/** Max simultaneous outbound dial jobs on the outbound-calls worker. */
export function outboundMaxConcurrentCalls(): number {
	return intEnv("OUTBOUND_MAX_CONCURRENT_CALLS", 5);
}

/** Max outbound call starts per second when scheduling a campaign. */
export function outboundMaxCps(): number {
	return intEnv("OUTBOUND_MAX_CPS", 1);
}

/** Cap how many eligible employees one campaign run may enqueue. */
export function outboundCampaignLimit(): number {
	return intEnv("OUTBOUND_CAMPAIGN_LIMIT", 200);
}

export function outboundDefaultCountryCode(): string {
	return process.env.OUTBOUND_DEFAULT_COUNTRY_CODE?.trim() || "+91";
}

/** Registered LiveKit worker name — single AHC helper agent for all calls. */
export function outboundAgentName(): string {
	return (
		process.env.LIVEKIT_AGENT_NAME?.trim() ||
		process.env.LIVEKIT_AGENT_OUTBOUND?.trim() ||
		"ahc-helper"
	);
}

export function outboundSipTrunkId(): string {
	return requireEnv("LIVEKIT_SIP_OUTBOUND_TRUNK_ID");
}

export function outboundFromNumber(): string | undefined {
	return process.env.LIVEKIT_OUTBOUND_FROM_NUMBER?.trim() || undefined;
}

export function livekitHttpUrl(): string {
	const url = requireEnv("LIVEKIT_URL");
	return url.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
}

export function livekitApiKey(): string {
	return requireEnv("LIVEKIT_API_KEY");
}

export function livekitApiSecret(): string {
	return requireEnv("LIVEKIT_API_SECRET");
}

/** Milliseconds between successive call starts for the configured CPS. */
export function outboundCpsIntervalMs(): number {
	const cps = outboundMaxCps();
	return Math.max(1, Math.ceil(1000 / cps));
}
