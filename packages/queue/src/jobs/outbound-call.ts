import {
	getAhcOutboundQueueItem,
	setAhcOutboundQueueStatus,
} from "@repo/database";
import { logger } from "@repo/logs";
import type { Job } from "bullmq";
import { isWithinOutboundCallingWindow } from "../lib/calling-window";
import { placeOutboundCall } from "../lib/livekit-outbound";
import type { JobPayloads } from "../queues";

/** Dial one queue item via LiveKit SIP + agent dispatch. */
export async function outboundCall(job: Job<JobPayloads["outbound-call"]>) {
	const { queueItemId, employeeId, username, email, phoneE164, eligibilityReason } =
		job.data;

	const item = await getAhcOutboundQueueItem(queueItemId);
	if (!item) {
		logger.warn(`[queue] outbound-call missing queue item ${queueItemId}`);
		return;
	}
	if (item.status === "PAUSED" || item.status === "CANCELLED") {
		logger.info(
			`[queue] outbound-call skipped ${employeeId} — status=${item.status}`,
		);
		return;
	}
	if (item.status === "COMPLETED") {
		logger.info(`[queue] outbound-call already completed ${employeeId}`);
		return;
	}
	if (!isWithinOutboundCallingWindow()) {
		await setAhcOutboundQueueStatus(queueItemId, "PENDING", {
			lastError: "Deferred — outside IST calling window",
			bullJobId: null,
		});
		logger.info(
			`[queue] outbound-call deferred ${employeeId} — outside IST window`,
		);
		return;
	}

	await setAhcOutboundQueueStatus(queueItemId, "DIALING", {
		startedAt: new Date(),
		incrementAttempts: true,
		lastError: null,
	});

	logger.info(
		`[queue] outbound-call start ${employeeId} → ${phoneE164} (${eligibilityReason})`,
	);

	try {
		const result = await placeOutboundCall({
			employeeId,
			username,
			email,
			phoneE164,
			eligibilityReason,
			baseLocationDescription: job.data.baseLocationDescription,
			queueItemId,
		});

		await setAhcOutboundQueueStatus(queueItemId, "COMPLETED", {
			completedAt: new Date(),
			lastError: null,
		});

		logger.success(
			`[queue] outbound-call connected ${employeeId} room=${result.roomName} participant=${result.participantIdentity}`,
		);
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		const maxAttempts = job.opts.attempts ?? 1;
		const finalAttempt = job.attemptsMade + 1 >= maxAttempts;
		await setAhcOutboundQueueStatus(
			queueItemId,
			finalAttempt ? "FAILED" : "PENDING",
			{
				completedAt: finalAttempt ? new Date() : null,
				lastError: message.slice(0, 500),
				bullJobId: finalAttempt ? (job.id ?? null) : null,
			},
		);
		throw err;
	}
}
