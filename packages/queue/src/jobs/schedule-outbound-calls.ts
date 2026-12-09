import {
	createAhcOutboundQueueItem,
	findActiveOutboundQueueItem,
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

	const candidates = await listAhcOutboundCandidates({ ics, limit: limit * 3 });
	let added = 0;
	let skipped = 0;
	let slot = 0;

	for (const row of candidates) {
		if (added >= limit) break;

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

		const existing = await findActiveOutboundQueueItem(row.id);
		if (existing) {
			skipped += 1;
			continue;
		}

		const scheduledFor = nextOutboundSlotAt(slot);
		await createAhcOutboundQueueItem({
			employeeId: row.id,
			phoneE164,
			eligibilityReason: decision.reason,
			source: "CAMPAIGN",
			scheduledFor,
			createdBy: "schedule-outbound-calls",
		});
		added += 1;
		slot += 1;
	}

	logger.success(
		`[queue] schedule-outbound-calls added=${added} skipped=${skipped} scanned=${candidates.length} cps=${outboundMaxCps()} (job ${job.id})`,
	);
}
