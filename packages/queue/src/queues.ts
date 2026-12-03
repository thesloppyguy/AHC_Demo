import { type JobsOptions, Queue } from "bullmq";
import { getConnection } from "./connection";

/** Payload type for every job, keyed by job name. Add new jobs here. */
export interface JobPayloads {
	"daily-housekeeping": Record<string, never>;
	"send-email": { to: string; subject: string; body: string };
}

export type JobName = keyof JobPayloads;

/** Queue names. Jobs of the same queue share a worker and its concurrency. */
export const QUEUES = {
	/** Cron-driven jobs (daily, etc.). */
	scheduled: "scheduled",
	/** Ad-hoc jobs enqueued by application code. */
	tasks: "tasks",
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

export async function closeQueues() {
	await Promise.all([...queues.values()].map((q) => q.close()));
	queues.clear();
}
