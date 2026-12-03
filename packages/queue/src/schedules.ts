import { getQueue, type JobName, QUEUES } from "./queues";

const TZ = process.env.QUEUE_TIMEZONE ?? "UTC";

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
		id: "daily-housekeeping",
		pattern: "0 2 * * *",
		job: "daily-housekeeping",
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
