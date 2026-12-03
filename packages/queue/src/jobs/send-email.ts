import { logger } from "@repo/logs";
import type { Job } from "bullmq";
import type { JobPayloads } from "../queues";

/** Example ad-hoc job. Wire up @repo/mail here when needed. */
export async function sendEmail(job: Job<JobPayloads["send-email"]>) {
	logger.info(`[queue] send-email to ${job.data.to}`);
	// TODO: call sendEmail from @repo/mail
}
