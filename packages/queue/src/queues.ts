import { type JobsOptions, Queue } from "bullmq";
import { getConnection } from "./connection";
import { outboundMaxConcurrentCalls } from "./lib/outbound-config";

/** Payload type for every job, keyed by job name. Add new jobs here. */
export interface JobPayloads {
	"daily-housekeeping": Record<string, never>;
	"employee-sync": { ics?: string[] };
	"schedule-outbound-calls": {
		ics?: string[];
		limit?: number;
	};
	"dispatch-outbound-queue": Record<string, never>;
	"outbound-call": {
		queueItemId: string;
		employeeId: string;
		username: string;
		email: string | null;
		phoneE164: string;
		eligibilityReason: string;
		baseLocationDescription?: string | null;
	};
	"send-email": { to: string; subject: string; body: string };
}

export type JobName = keyof JobPayloads;

/** Queue names. Jobs of the same queue share a worker and its concurrency. */
export const QUEUES = {
	/** Cron-driven jobs (daily, etc.). */
	scheduled: "scheduled",
	/** Ad-hoc jobs enqueued by application code. */
	tasks: "tasks",
	/** Outbound SIP dials — concurrency = OUTBOUND_MAX_CONCURRENT_CALLS. */
	outboundCalls: "outbound-calls",
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

const defaultJobOptions: JobsOptions = {
	attempts: 3,
	backoff: { type: "exponential", delay: 5_000 },
	removeOnComplete: { age: 24 * 3600, count: 1000 },
	removeOnFail: { age: 7 * 24 * 3600 },
};

const queues = new Map<QueueName, Queue>();

export function getQueue(name: QueueName): Queue {
	let queue = queues.get(name);
	if (!queue) {
		queue = new Queue(name, {
			connection: getConnection(),
			defaultJobOptions,
		});
		queues.set(name, queue);
	}
	return queue;
}

/** Enqueue an ad-hoc job from anywhere (API route, server action, ...). */
export function enqueue<N extends JobName>(
	name: N,
	data: JobPayloads[N],
	opts?: JobsOptions,
) {
	return getQueue(QUEUES.tasks).add(name, data, opts);
}

/** Enqueue a single outbound dial onto the rate/concurrency-limited queue. */
export function enqueueOutboundCall(
	data: JobPayloads["outbound-call"],
	opts?: JobsOptions,
) {
	return getQueue(QUEUES.outboundCalls).add("outbound-call", data, opts);
}

/** Best-effort removal of a queued/delayed outbound dial job. */
export async function removeOutboundCallJob(jobId: string | null | undefined) {
	if (!jobId) return false;
	const job = await getQueue(QUEUES.outboundCalls).getJob(jobId);
	if (!job) return false;
	await job.remove();
	return true;
}

/** Enqueue a campaign that selects eligible employees into the durable queue. */
export function enqueueOutboundCampaign(
	data: JobPayloads["schedule-outbound-calls"] = {},
	opts?: JobsOptions,
) {
	return getQueue(QUEUES.tasks).add("schedule-outbound-calls", data, opts);
}

export function outboundWorkerConcurrency(): number {
	return outboundMaxConcurrentCalls();
}

export async function closeQueues() {
	await Promise.all([...queues.values()].map((q) => q.close()));
	queues.clear();
}
