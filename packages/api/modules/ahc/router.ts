import { ORPCError, type } from "@orpc/server";
import { listAhcAuditLogs } from "@repo/database";
import { adminProcedure, protectedProcedure } from "../../orpc/procedures";
import { getCallLog, listCallLogs } from "./call-logs";
import { claimsRouter } from "./claims";
import {
	addEmployeeToOutboundQueue,
	dequeueAllOutboundQueue,
	enqueueOutboundQueueCampaign,
	listOutboundQueue,
	pauseOutboundQueueConsumption,
	pauseOutboundQueueItem,
	removeOutboundQueueItem,
	unpauseOutboundQueueConsumption,
	unpauseOutboundQueueItem,
} from "./outbound-queue";
import { getPerson, getPersonByEmail, listPeople } from "./people";
import { getDashboardSummary, triggerEmployeeSync } from "./service";
import { simulateOutboundCall, voiceToken } from "./voice";

const meGet = protectedProcedure
	.route({
		method: "GET",
		path: "/ahc/me",
		tags: ["AHC"],
		summary: "Current user's AHC employee master profile",
	})
	.handler(async ({ context }) => {
		return (await getPersonByEmail(context.user.email)) ?? null;
	});

const adminPeopleList = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/admin/people",
		tags: ["AHC"],
		summary: "Paginated employee directory",
	})
	.input(
		type<{
			page?: number;
			pageSize?: number;
			search?: string;
			ic?: string;
			businessUnit?: string;
			ahcStatus?: "PENDING" | "SCHEDULED" | "COMPLETED" | "NOT_ELIGIBLE";
		}>(),
	)
	.handler(async ({ input }) => listPeople(input));

const adminPersonGet = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/admin/person",
		tags: ["AHC"],
		summary: "Employee detail with AHC history",
	})
	.input(type<{ employeeId: string }>())
	.handler(async ({ input }) => {
		const person = await getPerson(input.employeeId);
		if (!person) {
			throw new ORPCError("NOT_FOUND", {
				message: "Employee not found",
			});
		}
		return person;
	});

const dashboardSummary = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/dashboard/summary",
		tags: ["AHC"],
		summary: "Employee headcount and AHC coverage rollups",
	})
	.handler(async () => getDashboardSummary());

const dashboardSyncEmployees = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/dashboard/sync-employees",
		tags: ["AHC"],
		summary:
			"Enqueue employee-master + AHC dashboard sync for all configured ICs",
	})
	.handler(async ({ context }) =>
		triggerEmployeeSync(context.user.email),
	);

const auditTrailList = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/audit-trail",
		tags: ["AHC"],
		summary: "Worker and system audit trail",
	})
	.input(type<{ limit?: number; action?: string }>())
	.handler(async ({ input }) => {
		const rows = await listAhcAuditLogs({
			limit: input.limit,
			action: input.action,
		});
		return rows.map((row) => ({
			id: row.id,
			actor: row.actor,
			action: row.action,
			subject: row.subject,
			detail: row.detail,
			createdAt: row.createdAt.toISOString(),
		}));
	});

const outboundQueueList = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/outbound-queue",
		tags: ["AHC"],
		summary: "List outbound call queue items",
	})
	.input(
		type<{
			status?:
				| "PENDING"
				| "PAUSED"
				| "DIALING"
				| "COMPLETED"
				| "FAILED"
				| "CANCELLED"
				| "ACTIVE"
				| "ALL";
			page?: number;
			pageSize?: number;
		}>(),
	)
	.handler(async ({ input }) => listOutboundQueue(input));

const outboundQueueAdd = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/outbound-queue/add",
		tags: ["AHC"],
		summary: "Manually add an employee to the outbound call queue",
	})
	.input(type<{ employeeId: string; force?: boolean }>())
	.handler(async ({ input, context }) =>
		addEmployeeToOutboundQueue({
			employeeId: input.employeeId,
			force: input.force,
			createdBy: context.user.email,
		}),
	);

const outboundQueuePause = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/outbound-queue/pause",
		tags: ["AHC"],
		summary: "Pause an outbound queue item",
	})
	.input(type<{ id: string }>())
	.handler(async ({ input }) => pauseOutboundQueueItem(input.id));

const outboundQueueUnpause = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/outbound-queue/unpause",
		tags: ["AHC"],
		summary: "Unpause an outbound queue item",
	})
	.input(type<{ id: string }>())
	.handler(async ({ input }) => unpauseOutboundQueueItem(input.id));

const outboundQueueRemove = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/outbound-queue/remove",
		tags: ["AHC"],
		summary: "Remove an outbound queue item",
	})
	.input(type<{ id: string }>())
	.handler(async ({ input }) => removeOutboundQueueItem(input.id));

const outboundQueuePauseConsumption = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/outbound-queue/pause-consumption",
		tags: ["AHC"],
		summary: "Stop releasing outbound queue items to the dialer",
	})
	.handler(async ({ context }) =>
		pauseOutboundQueueConsumption(context.user.email),
	);

const outboundQueueUnpauseConsumption = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/outbound-queue/unpause-consumption",
		tags: ["AHC"],
		summary: "Resume releasing outbound queue items to the dialer",
	})
	.handler(async ({ context }) =>
		unpauseOutboundQueueConsumption(context.user.email),
	);

const outboundQueueDequeueAll = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/outbound-queue/dequeue-all",
		tags: ["AHC"],
		summary: "Cancel every active outbound queue item",
	})
	.handler(async ({ context }) =>
		dequeueAllOutboundQueue(context.user.email),
	);

const outboundQueueEnqueueCampaign = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/outbound-queue/enqueue-campaign",
		tags: ["AHC"],
		summary:
			"Scan eligible employees and add them to the outbound call queue",
	})
	.handler(async ({ context }) =>
		enqueueOutboundQueueCampaign(context.user.email),
	);

const callLogsList = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/call-logs",
		tags: ["AHC"],
		summary: "List voice call transcripts and recordings",
	})
	.input(
		type<{
			page?: number;
			pageSize?: number;
			source?: "SIMULATION" | "OUTBOUND" | "WEB" | "ALL";
			status?: "STARTED" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | "ALL";
			search?: string;
		}>(),
	)
	.handler(async ({ input }) => listCallLogs(input));

const callLogsGet = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/call-logs/detail",
		tags: ["AHC"],
		summary: "Call log detail with transcript and signed recording URL",
	})
	.input(type<{ id: string }>())
	.handler(async ({ input }) => getCallLog(input.id));

export const ahcRouter = {
	me: {
		get: meGet,
		...claimsRouter.me,
	},
	voice: {
		token: voiceToken,
		simulateCall: simulateOutboundCall,
	},
	approvals: claimsRouter.approvals,
	claims: claimsRouter.claims,
	admin: {
		people: adminPeopleList,
		person: adminPersonGet,
	},
	dashboard: {
		summary: dashboardSummary,
		syncEmployees: dashboardSyncEmployees,
		auditTrail: auditTrailList,
	},
	outboundQueue: {
		list: outboundQueueList,
		add: outboundQueueAdd,
		pause: outboundQueuePause,
		unpause: outboundQueueUnpause,
		remove: outboundQueueRemove,
		pauseConsumption: outboundQueuePauseConsumption,
		unpauseConsumption: outboundQueueUnpauseConsumption,
		dequeueAll: outboundQueueDequeueAll,
		enqueueCampaign: outboundQueueEnqueueCampaign,
	},
	callLogs: {
		list: callLogsList,
		get: callLogsGet,
	},
};
