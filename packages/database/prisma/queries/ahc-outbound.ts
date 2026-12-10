import { db } from "../client";

export const OUTBOUND_QUEUE_STATUSES = [
	"PENDING",
	"PAUSED",
	"DIALING",
	"COMPLETED",
	"FAILED",
	"CANCELLED",
] as const;

export type OutboundQueueStatus = (typeof OUTBOUND_QUEUE_STATUSES)[number];

const activeStatuses = ["PENDING", "PAUSED", "DIALING"] as const;

export async function listAhcOutboundQueue({
	status,
	page = 1,
	pageSize = 50,
}: {
	status?: OutboundQueueStatus | "ACTIVE" | "ALL";
	page?: number;
	pageSize?: number;
} = {}) {
	const where =
		!status || status === "ALL"
			? {}
			: status === "ACTIVE"
				? { status: { in: [...activeStatuses] } }
				: { status };

	const [total, rows] = await Promise.all([
		db.ahcOutboundQueueItem.count({ where }),
		db.ahcOutboundQueueItem.findMany({
			where,
			orderBy: [{ createdAt: "desc" }],
			skip: (page - 1) * pageSize,
			take: pageSize,
			include: {
				employee: {
					select: {
						employeeId: true,
						username: true,
						email: true,
						phoneNumber: true,
						ic: true,
						icDescription: true,
						baseLocationDescription: true,
						businessUnitDescription: true,
					},
				},
			},
		}),
	]);

	return { total, rows, page, pageSize };
}

export async function getAhcOutboundQueueItem(id: string) {
	return await db.ahcOutboundQueueItem.findUnique({
		where: { id },
		include: {
			employee: {
				select: {
					employeeId: true,
					username: true,
					email: true,
					phoneNumber: true,
					ic: true,
					icDescription: true,
					baseLocationDescription: true,
				},
			},
		},
	});
}

export async function findActiveOutboundQueueItem(employeeId: string) {
	return await db.ahcOutboundQueueItem.findFirst({
		where: {
			employeeId,
			status: { in: [...activeStatuses] },
		},
		orderBy: { createdAt: "desc" },
	});
}

/** Employee ids that already have an active outbound queue row. */
export async function listActiveOutboundEmployeeIds() {
	const rows = await db.ahcOutboundQueueItem.findMany({
		where: { status: { in: [...activeStatuses] } },
		select: { employeeId: true },
		distinct: ["employeeId"],
	});
	return new Set(rows.map((row) => row.employeeId));
}

export async function createAhcOutboundQueueItem(data: {
	employeeId: string;
	phoneE164: string;
	eligibilityReason: string;
	source: "CAMPAIGN" | "MANUAL";
	scheduledFor?: Date | null;
	createdBy?: string | null;
}) {
	return await db.ahcOutboundQueueItem.create({
		data: {
			employeeId: data.employeeId,
			phoneE164: data.phoneE164,
			eligibilityReason: data.eligibilityReason,
			source: data.source,
			scheduledFor: data.scheduledFor ?? null,
			createdBy: data.createdBy ?? null,
			status: "PENDING",
		},
		include: {
			employee: {
				select: {
					employeeId: true,
					username: true,
					email: true,
					phoneNumber: true,
					ic: true,
					icDescription: true,
					baseLocationDescription: true,
					businessUnitDescription: true,
				},
			},
		},
	});
}

/** Bulk-insert campaign rows (no nested employee include). */
export async function createAhcOutboundQueueItemsBulk(
	items: Array<{
		employeeId: string;
		phoneE164: string;
		eligibilityReason: string;
		source: "CAMPAIGN" | "MANUAL";
		scheduledFor?: Date | null;
		createdBy?: string | null;
	}>,
	batchSize = 500,
) {
	if (items.length === 0) return 0;

	let created = 0;
	for (let i = 0; i < items.length; i += batchSize) {
		const chunk = items.slice(i, i + batchSize);
		const result = await db.ahcOutboundQueueItem.createMany({
			data: chunk.map((item) => ({
				employeeId: item.employeeId,
				phoneE164: item.phoneE164,
				eligibilityReason: item.eligibilityReason,
				source: item.source,
				scheduledFor: item.scheduledFor ?? null,
				createdBy: item.createdBy ?? null,
				status: "PENDING",
			})),
		});
		created += result.count;
	}
	return created;
}

export async function setAhcOutboundQueueStatus(
	id: string,
	status: OutboundQueueStatus,
	extra?: {
		lastError?: string | null;
		bullJobId?: string | null;
		scheduledFor?: Date | null;
		startedAt?: Date | null;
		completedAt?: Date | null;
		incrementAttempts?: boolean;
	},
) {
	return await db.ahcOutboundQueueItem.update({
		where: { id },
		data: {
			status,
			...(extra?.lastError !== undefined
				? { lastError: extra.lastError }
				: {}),
			...(extra?.bullJobId !== undefined
				? { bullJobId: extra.bullJobId }
				: {}),
			...(extra?.scheduledFor !== undefined
				? { scheduledFor: extra.scheduledFor }
				: {}),
			...(extra?.startedAt !== undefined
				? { startedAt: extra.startedAt }
				: {}),
			...(extra?.completedAt !== undefined
				? { completedAt: extra.completedAt }
				: {}),
			...(extra?.incrementAttempts ? { attempts: { increment: 1 } } : {}),
		},
	});
}

export async function claimPendingOutboundQueueItems(limit: number) {
	const now = new Date();
	const rows = await db.ahcOutboundQueueItem.findMany({
		where: {
			status: "PENDING",
			bullJobId: null,
			OR: [{ scheduledFor: null }, { scheduledFor: { lte: now } }],
		},
		orderBy: [{ scheduledFor: "asc" }, { createdAt: "asc" }],
		take: limit,
		include: {
			employee: {
				select: {
					employeeId: true,
					username: true,
					email: true,
					baseLocationDescription: true,
				},
			},
		},
	});
	return rows;
}

export async function countDialingOutboundQueueItems() {
	return await db.ahcOutboundQueueItem.count({ where: { status: "DIALING" } });
}

/** Active items that can still be dialed or are in-flight. */
export async function listActiveOutboundQueueItems() {
	return await db.ahcOutboundQueueItem.findMany({
		where: { status: { in: [...activeStatuses] } },
		select: {
			id: true,
			status: true,
			bullJobId: true,
		},
		orderBy: { createdAt: "asc" },
	});
}

/** Cancel every active queue item (dequeue all). */
export async function cancelActiveOutboundQueueItems() {
	const now = new Date();
	const result = await db.ahcOutboundQueueItem.updateMany({
		where: { status: { in: [...activeStatuses] } },
		data: {
			status: "CANCELLED",
			bullJobId: null,
			completedAt: now,
		},
	});
	return result.count;
}

const OUTBOUND_CONTROL_ID = "default";

export async function isOutboundConsumptionPaused() {
	const row = await db.ahcOutboundQueueControl.findUnique({
		where: { id: OUTBOUND_CONTROL_ID },
		select: { consumptionPaused: true },
	});
	return row?.consumptionPaused ?? false;
}

export async function setOutboundConsumptionPaused(
	paused: boolean,
	updatedBy?: string | null,
) {
	return await db.ahcOutboundQueueControl.upsert({
		where: { id: OUTBOUND_CONTROL_ID },
		create: {
			id: OUTBOUND_CONTROL_ID,
			consumptionPaused: paused,
			updatedBy: updatedBy ?? null,
		},
		update: {
			consumptionPaused: paused,
			updatedBy: updatedBy ?? null,
		},
	});
}
