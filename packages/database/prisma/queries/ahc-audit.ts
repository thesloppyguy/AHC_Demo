import type { Prisma } from "../generated/client";
import { db } from "../client";

export async function createAhcAuditLog(data: {
	actor: string;
	action: string;
	subject?: string | null;
	detail?: unknown;
}) {
	return await db.ahcAuditLog.create({
		data: {
			actor: data.actor,
			action: data.action,
			subject: data.subject ?? null,
			detail:
				data.detail === undefined
					? undefined
					: (JSON.parse(JSON.stringify(data.detail)) as Prisma.InputJsonValue),
		},
	});
}

export async function listAhcAuditLogs({
	limit = 50,
	action,
}: {
	limit?: number;
	action?: string;
} = {}) {
	return await db.ahcAuditLog.findMany({
		where: action ? { action } : undefined,
		orderBy: { createdAt: "desc" },
		take: Math.min(Math.max(limit, 1), 200),
	});
}
