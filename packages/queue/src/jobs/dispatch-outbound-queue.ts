import {
	claimPendingOutboundQueueItems,
	countDialingOutboundQueueItems,
	isOutboundConsumptionPaused,
	setAhcOutboundQueueStatus,
} from "@repo/database";
import { logger } from "@repo/logs";
import type { Job } from "bullmq";
import {
	isWithinOutboundCallingWindow,
	msUntil,
	nextOutboundSlotAt,
} from "../lib/calling-window";
import { outboundMaxConcurrentCalls } from "../lib/outbound-config";
import { enqueueOutboundCall, type JobPayloads } from "../queues";

/**
 * Release PENDING outbound queue rows into the dial worker, only inside the
 * IST calling window, respecting MAX_CONCURRENT_CALLS and MAX_CPS pacing.
 */
export async function dispatchOutboundQueue(
	_job: Job<JobPayloads["dispatch-outbound-queue"]>,
) {
	if (await isOutboundConsumptionPaused()) {
		logger.info(
			"[queue] dispatch-outbound-queue skipped — consumption paused",
		);
		return;
	}

	if (!isWithinOutboundCallingWindow()) {
		logger.info(
			"[queue] dispatch-outbound-queue skipped — outside IST calling window",
		);
		return;
	}

	const dialing = await countDialingOutboundQueueItems();
	const capacity = Math.max(0, outboundMaxConcurrentCalls() - dialing);
	if (capacity === 0) {
		logger.info(
			`[queue] dispatch-outbound-queue skipped — at capacity (${dialing} dialing)`,
		);
		return;
	}

	const rows = await claimPendingOutboundQueueItems(capacity);
	if (rows.length === 0) {
		logger.info("[queue] dispatch-outbound-queue — nothing pending");
		return;
	}

	let released = 0;
	for (const [index, row] of rows.entries()) {
		// Skip rows that already have an active bull job id pending dial.
		if (row.bullJobId) continue;

		const slotAt = nextOutboundSlotAt(index);
		const delay = msUntil(slotAt);

		const bullJob = await enqueueOutboundCall(
			{
				queueItemId: row.id,
				employeeId: row.employee.employeeId,
				username: row.employee.username,
				email: row.employee.email,
				phoneE164: row.phoneE164,
				eligibilityReason: row.eligibilityReason,
				baseLocationDescription: row.employee.baseLocationDescription,
			},
			{
				delay,
				jobId: `outbound-call-${row.id}`,
				attempts: 2,
				backoff: { type: "fixed", delay: 60_000 },
			},
		);

		await setAhcOutboundQueueStatus(row.id, "PENDING", {
			bullJobId: bullJob.id ?? null,
			scheduledFor: slotAt,
		});
		released += 1;
	}

	logger.success(
		`[queue] dispatch-outbound-queue released=${released} dialing=${dialing} capacity=${capacity}`,
	);
}
