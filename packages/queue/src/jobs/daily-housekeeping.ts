import { logger } from "@repo/logs";
import type { Job } from "bullmq";

/** Example daily job. Replace the body with real work. */
export async function dailyHousekeeping(job: Job) {
	logger.info(`[queue] daily-housekeeping started (job ${job.id})`);
	// TODO: put daily work here (reminders, cleanup, reports, ...)
}
