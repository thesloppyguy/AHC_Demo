import {
	createAhcOutboundQueueItemsBulk,
	listActiveOutboundEmployeeIds,
	listAhcOutboundCandidates,
} from "@repo/database";
import { logger } from "@repo/logs";
import type { Job } from "bullmq";
import { nextOutboundSlotAt } from "../lib/calling-window";
import {
	evaluateOutboundEligibility,
	normalizePhoneNumber,
} from "../lib/eligibility";
import {
	outboundCampaignLimit,
	outboundDefaultCountryCode,
	outboundMaxCps,
} from "../lib/outbound-config";
import type { JobPayloads } from "../queues";

/**
 * Find eligible employees and add them to the durable outbound queue.
 * Actual dials are released by `dispatch-outbound-queue` inside the IST window.
 */
export async function scheduleOutboundCalls(
	job: Job<JobPayloads["schedule-outbound-calls"]>,
) {
	const limit = job.data.limit ?? outboundCampaignLimit();
	const ics = job.data.ics;
	const countryCode = outboundDefaultCountryCode();

	logger.info(
		`[queue] schedule-outbound-calls start limit=${limit} (job ${job.id})`,
	);
	await job.updateProgress(5);

	const [candidates, alreadyQueued] = await Promise.all([
		listAhcOutboundCandidates({ ics, limit: limit * 3 }),
		listActiveOutboundEmployeeIds(),
	]);
	await job.updateProgress(25);

	const toCreate: Array<{
		employeeId: string;
		phoneE164: string;
		eligibilityReason: string;
		source: "CAMPAIGN";
		scheduledFor: Date;
		createdBy: string;
	}> = [];
	let skipped = 0;
	let slot = 0;

	for (const row of candidates) {
		if (toCreate.length >= limit) break;

		const phoneE164 = normalizePhoneNumber(row.phoneNumber, countryCode);
		if (!phoneE164) {
			skipped += 1;
			continue;
		}

		const decision = evaluateOutboundEligibility({
			dateOfBirth: row.dateOfBirth,
			dateOfHiring: row.dateOfHiring,
			lastCheckupDate: row.appointments[0]?.ahcDoneOn ?? null,
			phoneNumber: phoneE164,
		});
		if (!decision.eligible) {
			skipped += 1;
			continue;
		}

		if (alreadyQueued.has(row.id)) {
			skipped += 1;
			continue;
		}

		// Avoid duplicates within this campaign batch.
		alreadyQueued.add(row.id);
		toCreate.push({
			employeeId: row.id,
			phoneE164,
			eligibilityReason: decision.reason,
			source: "CAMPAIGN",
			scheduledFor: nextOutboundSlotAt(slot),
			createdBy: "schedule-outbound-calls",
		});
		slot += 1;
	}

	await job.updateProgress(60);
	const added = await createAhcOutboundQueueItemsBulk(toCreate);
	await job.updateProgress(100);

	logger.success(
		`[queue] schedule-outbound-calls added=${added} skipped=${skipped} scanned=${candidates.length} cps=${outboundMaxCps()} (job ${job.id})`,
	);
}
