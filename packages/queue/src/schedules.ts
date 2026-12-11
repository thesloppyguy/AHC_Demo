import { getQueue, type JobName, QUEUES } from "./queues";

const TZ = process.env.QUEUE_TIMEZONE ?? "Asia/Kolkata";

interface Schedule {
	/** Stable id: re-registering the same id updates it instead of duplicating. */
	id: string;
	/** Cron pattern, evaluated in QUEUE_TIMEZONE. */
	pattern: string;
	job: JobName;
}

/** All recurring jobs. Add a line here to schedule a new one. */
export const SCHEDULES: Schedule[] = [
	{
		id: "employee-sync",
		pattern: "0 3 * * *",
		job: "employee-sync",
	},
	// {
	// 	// Weekdays 09:55 IST — fill the durable queue before the calling window.
	// 	id: "schedule-outbound-calls",
	// 	pattern: "55 9 * * 1-5",
	// 	job: "schedule-outbound-calls",
	// },
	{
		// Every minute during calling hours — dispatcher no-ops outside 10–20 IST.
		id: "dispatch-outbound-queue",
		pattern: "* 10-19 * * *",
		job: "dispatch-outbound-queue",
	},
];

export async function registerSchedules() {
	const queue = getQueue(QUEUES.scheduled);
	const ids = new Set(SCHEDULES.map((s) => s.id));

	for (const s of SCHEDULES) {
		await queue.upsertJobScheduler(
			s.id,
			{ pattern: s.pattern, tz: TZ },
			{ name: s.job, data: {} },
		);
	}

	// Drop schedulers that were removed from SCHEDULES.
	for (const existing of await queue.getJobSchedulers()) {
		if (existing.key && !ids.has(existing.key)) {
			await queue.removeJobScheduler(existing.key);
		}
	}
}
