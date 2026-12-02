import { ORPCError, type } from "@orpc/server";
import {
	createAhcAuditLog,
	createAhcClaim,
	getAhcBillDocument,
	getAhcCampPlans,
	getAhcEmployeeIdByName,
	listAhcBillDocuments,
	listAhcOpenEscalations,
	markAhcEmployeeCompleted,
	setAhcBillStatus,
	setAhcCampPlanStatus,
	setAhcDemoDate,
} from "@repo/database";
import { adminProcedure, protectedProcedure } from "../../orpc/procedures";
import { claimsRouter, decodeClaimFiles, type UploadedFile } from "./claims";
import {
	addDays,
	ESCALATION_LABEL,
	type EscalationLevel,
} from "./lib/rules.ts";
import type { CheckupStatus } from "./lib/status.ts";
import {
	cancelCheckup,
	getCampSuggestions,
	getPerson,
	getPersonByEmail,
	getSchedulingOptions,
	listPeople,
	requestCamp,
	scheduleCheckup,
} from "./people";
import {
	getDashboardSummary,
	getStatutory40Cases,
	listCases,
	loadCases,
} from "./service";
import { voiceToken } from "./voice";

const dashboardSummary = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/dashboard/summary",
		tags: ["AHC"],
		summary: "AHC dashboard KPIs, funnel, escalation ladder",
	})
	.handler(async () => getDashboardSummary());

const statutory40 = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/dashboard/statutory40",
		tags: ["AHC"],
		summary: "Open statutory 40+ cases",
	})
	.handler(async () => getStatutory40Cases());

const employeesList = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/employees",
		tags: ["AHC"],
		summary: "List AHC cases with filters",
	})
	.input(
		type<{
			ic?: string;
			status?: "open" | "booked" | "completed";
			statutory40Only?: boolean;
			limit?: number;
		}>(),
	)
	.handler(async ({ input }) => listCases(input));

/** Demo control: move the demo clock forward. Escalations recompute from it. */
const advanceClock = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/demo/advance-clock",
		tags: ["AHC"],
		summary: "Advance the AHC demo clock by N days",
	})
	.input(type<{ days: number }>())
	.handler(async ({ input, context }) => {
		const { demoDate } = await loadCases();
		const next = addDays(demoDate, Math.min(Math.max(input.days, 1), 60));
		await setAhcDemoDate(new Date(`${next}T00:00:00Z`));
		await createAhcAuditLog({
			actor: context.user.email,
			action: "DEMO_ADVANCE_CLOCK",
			detail: { from: demoDate, to: next },
		});
		return { demoDate: next };
	});

/**
 * Demo control: simulate a provider completion feed for booked, not-yet-completed
 * employees. Feed completions carry no human touch (F10 in the pack).
 */
const runProviderFeed = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/demo/provider-feed",
		tags: ["AHC"],
		summary: "Simulate provider completion feed for booked cases",
	})
	.input(type<{ count: number }>())
	.handler(async ({ input, context }) => {
		const { cases, demoDate } = await loadCases();
		const targets = cases
			.filter((c) => c.isBooked && !c.isCompleted && c.isEligible)
			.slice(0, Math.min(Math.max(input.count, 1), 50));
		const completedOn = new Date(`${demoDate}T00:00:00Z`);

		for (const c of targets) {
			await markAhcEmployeeCompleted({
				employeeId: c.employeeId,
				source: "PROVIDER_FEED",
				provider: c.provider ?? "Provider (self-arranged)",
				humanTouch: false,
				completedOn,
			});
		}
		await createAhcAuditLog({
			actor: "system",
			action: "PROVIDER_FEED_RUN",
			detail: { completed: targets.map((t) => t.employeeId) },
		});
		return { completed: targets.length };
	});

async function requireMe(email: string) {
	const me = await getPersonByEmail(email);
	if (!me) {
		throw new ORPCError("NOT_FOUND", {
			message: "No AHC employee record is linked to your account.",
		});
	}
	return me;
}

const asError = (e: unknown): never => {
	throw new ORPCError("BAD_REQUEST", {
		message: e instanceof Error ? e.message : "Request failed",
	});
};

const meGet = protectedProcedure
	.route({
		method: "GET",
		path: "/ahc/me",
		tags: ["AHC"],
		summary: "My AHC record",
	})
	.handler(async ({ context }) => await getPersonByEmail(context.user.email));

const meSlots = protectedProcedure
	.route({
		method: "POST",
		path: "/ahc/me/slots",
		tags: ["AHC"],
		summary: "Nearby centres and camp option for an address",
	})
	.input(type<{ address: string }>())
	.handler(async ({ input }) => await getSchedulingOptions(input.address));

const meSchedule = protectedProcedure
	.route({
		method: "POST",
		path: "/ahc/me/schedule",
		tags: ["AHC"],
		summary: "Schedule or reschedule my check-up",
	})
	.input(type<{ slotId: string; subject?: "EMPLOYEE" | "SPOUSE" }>())
	.handler(async ({ input, context }) => {
		const me = await requireMe(context.user.email);
		return await scheduleCheckup(
			me.employeeId,
			input.slotId,
			{ email: context.user.email, by: "HUMAN" },
			input.subject ?? "EMPLOYEE",
		).catch(asError);
	});

const meCancel = protectedProcedure
	.route({
		method: "POST",
		path: "/ahc/me/cancel",
		tags: ["AHC"],
		summary: "Cancel my check-up",
	})
	.input(type<{ subject?: "EMPLOYEE" | "SPOUSE" }>())
	.handler(async ({ input, context }) => {
		const me = await requireMe(context.user.email);
		return await cancelCheckup(
			me.employeeId,
			{ email: context.user.email, by: "HUMAN" },
			input.subject ?? "EMPLOYEE",
		);
	});

const meRequestCamp = protectedProcedure
	.route({
		method: "POST",
		path: "/ahc/me/camp",
		tags: ["AHC"],
		summary: "Opt for an area camp",
	})
	.input(type<{ address?: string }>())
	.handler(async ({ input, context }) => {
		const me = await requireMe(context.user.email);
		return await requestCamp(me.employeeId, input.address, {
			email: context.user.email,
			by: "HUMAN",
		}).catch(asError);
	});

const adminPeopleList = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/admin/people",
		tags: ["AHC"],
		summary: "Paginated list of all employees",
	})
	.input(
		type<{
			page?: number;
			pageSize?: number;
			search?: string;
			status?: CheckupStatus | "ALL" | "CAMP_REQUESTED";
			ic?: string;
		}>(),
	)
	.handler(async ({ input }) => await listPeople(input));

const adminPersonGet = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/admin/people/{employeeId}",
		tags: ["AHC"],
		summary: "Employee details",
	})
	.input(type<{ employeeId: string }>())
	.handler(async ({ input }) => {
		const p = await getPerson(input.employeeId);
		if (!p)
			throw new ORPCError("NOT_FOUND", { message: "Employee not found" });
		return p;
	});

const adminSlots = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/admin/slots",
		tags: ["AHC"],
		summary: "Scheduling options for an address",
	})
	.input(type<{ address: string }>())
	.handler(async ({ input }) => await getSchedulingOptions(input.address));

const adminSchedule = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/admin/schedule",
		tags: ["AHC"],
		summary: "Schedule a check-up for an employee",
	})
	.input(
		type<{
			employeeId: string;
			slotId: string;
			subject?: "EMPLOYEE" | "SPOUSE";
		}>(),
	)
	.handler(async ({ input, context }) => {
		return await scheduleCheckup(input.employeeId, input.slotId, {
			email: context.user.email,
			by: "ADMIN",
		}).catch(asError);
	});

const adminCancel = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/admin/cancel",
		tags: ["AHC"],
		summary: "Cancel an employee's check-up",
	})
	.input(type<{ employeeId: string; subject?: "EMPLOYEE" | "SPOUSE" }>())
	.handler(
		async ({ input, context }) =>
			await cancelCheckup(
				input.employeeId,
				{ email: context.user.email, by: "ADMIN" },
				input.subject ?? "EMPLOYEE",
			),
	);

const adminCamps = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/admin/camps",
		tags: ["AHC"],
		summary: "Camp demand and suggestions",
	})
	.handler(async () => await getCampSuggestions());

// --- Bill upload, exception queue, escalations, camp plans -----------------

const BILL_CONFIDENCE_THRESHOLD = 0.8;

const meUploadBill = protectedProcedure
	.route({
		method: "POST",
		path: "/ahc/me/bill",
		tags: ["AHC"],
		summary: "Submit a self-arranged check-up bill (extracted fields)",
	})
	.input(
		type<{
			provider: string | null;
			billDate: string | null;
			amount: number | null;
			confidence: number;
			rawText: string;
			/** The uploaded bill files, kept so a reviewer can preview them. */
			files?: UploadedFile[];
		}>(),
	)
	.handler(async ({ input, context }) => {
		const me = await requireMe(context.user.email);
		const status =
			input.confidence >= BILL_CONFIDENCE_THRESHOLD
				? "MATCHED"
				: "EXCEPTION";
		const { demoDate } = await loadCases();
		const today = new Date(`${demoDate}T00:00:00Z`);
		// The claim is a self-arranged check-up: it appears under "Previous
		// check-ups" with its reimbursement status and a review timeline.
		await createAhcClaim({
			employeeId: me.employeeId,
			subject: "EMPLOYEE",
			performedOn: input.billDate ? new Date(input.billDate) : today,
			provider: input.provider
				? `${input.provider} (self-arranged)`
				: `Self-arranged - ${me.city}`,
			packageTier: me.packageTier ?? "Basic_Preventive",
			amount: input.amount,
			today,
			author: context.user.email,
			bill: {
				patientName: me.fullName,
				confidence: input.confidence,
				status,
				rawText: input.rawText,
			},
			files: decodeClaimFiles(input.files),
		});
		await createAhcAuditLog({
			actor: context.user.email,
			action: "BILL_SUBMITTED",
			subject: me.employeeId,
			detail: { status, confidence: input.confidence },
		});
		return { status };
	});

const exceptionsList = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/exceptions",
		tags: ["AHC"],
		summary: "Low-confidence bills waiting for review",
	})
	.handler(async () => {
		const bills = await listAhcBillDocuments("EXCEPTION");
		return bills.map((b) => ({
			id: b.id,
			provider: b.provider,
			billDate: b.billDate ? b.billDate.toISOString().slice(0, 10) : null,
			patientName: b.patientName,
			amount: b.amount,
			confidence: b.confidence,
			rawText: b.rawText,
			employee: b.employee
				? {
						employeeId: b.employee.employeeId,
						fullName: b.employee.fullName,
						city: b.employee.city,
					}
				: null,
		}));
	});

/** Approve (record the completion, with human touch) or reject a bill. */
const exceptionsResolve = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/exceptions/resolve",
		tags: ["AHC"],
		summary: "Approve or reject an exception bill",
	})
	.input(
		type<{
			id: string;
			decision: "APPROVE" | "REJECT";
			employeeId?: string;
		}>(),
	)
	.handler(async ({ input, context }) => {
		const bill = await getAhcBillDocument(input.id);
		if (!bill || bill.status !== "EXCEPTION")
			throw new ORPCError("NOT_FOUND", {
				message: "That bill is not in the exception queue.",
			});

		if (input.decision === "REJECT") {
			await setAhcBillStatus(bill.id, { status: "REJECTED" });
			await createAhcAuditLog({
				actor: context.user.email,
				action: "BILL_REJECTED",
				subject: bill.employeeId,
				detail: { id: bill.id },
			});
			return { status: "REJECTED" as const };
		}

		const employeeId =
			input.employeeId ??
			bill.employee?.employeeId ??
			(bill.patientName
				? (await getAhcEmployeeIdByName(bill.patientName))?.employeeId
				: undefined);
		if (!employeeId)
			throw new ORPCError("BAD_REQUEST", {
				message: "No employee could be matched to this bill.",
			});

		const { demoDate } = await loadCases();
		await markAhcEmployeeCompleted({
			employeeId,
			source: "SSC_MAKER_CHECKER",
			provider: bill.provider,
			humanTouch: true,
			completedOn: new Date(`${demoDate}T00:00:00Z`),
		});
		await setAhcBillStatus(bill.id, { status: "MATCHED", employeeId });
		await createAhcAuditLog({
			actor: context.user.email,
			action: "BILL_APPROVED",
			subject: employeeId,
			detail: { id: bill.id },
		});
		return { status: "APPROVED" as const };
	});

/** Reverse SLA: the HRBP resolves an escalated case within 7 days of the HRBP stage. */
const HRBP_RESPONSE_DAYS = 7;

const escalationsList = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/escalations",
		tags: ["AHC"],
		summary: "Open escalations, most senior stage first",
	})
	.handler(async () => {
		const [rows, { demoDate }] = await Promise.all([
			listAhcOpenEscalations(),
			loadCases(),
		]);
		const day = 86_400_000;
		return rows.map((r) => {
			const triggered = r.triggeredOn.toISOString().slice(0, 10);
			const level = r.level as EscalationLevel;
			const deadline =
				level === "T2" ? addDays(triggered, HRBP_RESPONSE_DAYS) : null;
			return {
				id: r.id,
				stage: ESCALATION_LABEL[level],
				stageOrder: Number(r.level.slice(1)),
				ownerRole: r.ownerRole,
				triggeredOn: triggered,
				daysOpen: Math.max(
					0,
					Math.round(
						(Date.parse(demoDate) - Date.parse(triggered)) / day,
					),
				),
				responseDeadline: deadline,
				daysToDeadline: deadline
					? Math.round(
							(Date.parse(deadline) - Date.parse(demoDate)) / day,
						)
					: null,
				employee: r.employee,
			};
		});
	});

const campPlansList = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/camps/plans",
		tags: ["AHC"],
		summary: "Remote-site camp plans",
	})
	.handler(async () => {
		const plans = await getAhcCampPlans();
		return plans.map((p) => ({
			id: p.id,
			siteName: p.siteName,
			city: p.city,
			pendingHeadcount: p.pendingHeadcount,
			proposedCenter: p.proposedCenter,
			proposedDate: p.proposedDate
				? p.proposedDate.toISOString().slice(0, 10)
				: null,
			odDays: p.odDays,
			rationale: p.rationale,
			status: p.status,
		}));
	});

const campPlansDecide = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/camps/plans/decide",
		tags: ["AHC"],
		summary: "Approve or reject a camp plan (Medical Officer decision)",
	})
	.input(type<{ id: string; decision: "APPROVED" | "REJECTED" }>())
	.handler(async ({ input, context }) => {
		await setAhcCampPlanStatus(input.id, input.decision);
		await createAhcAuditLog({
			actor: context.user.email,
			action: `CAMP_PLAN_${input.decision}`,
			detail: { id: input.id },
		});
		return { status: input.decision };
	});

export const ahcRouter = {
	me: {
		get: meGet,
		slots: meSlots,
		schedule: meSchedule,
		cancel: meCancel,
		requestCamp: meRequestCamp,
		uploadBill: meUploadBill,
		...claimsRouter.me,
	},
	voice: { token: voiceToken },
	approvals: claimsRouter.approvals,
	claims: claimsRouter.claims,
	admin: {
		people: adminPeopleList,
		person: adminPersonGet,
		slots: adminSlots,
		schedule: adminSchedule,
		cancel: adminCancel,
		camps: adminCamps,
	},
	dashboard: {
		summary: dashboardSummary,
		statutory40,
	},
	employees: {
		list: employeesList,
	},
	exceptions: {
		list: exceptionsList,
		resolve: exceptionsResolve,
	},
	escalations: {
		list: escalationsList,
	},
	camps: {
		plans: campPlansList,
		decide: campPlansDecide,
	},
	demo: {
		advanceClock,
		runProviderFeed,
	},
};
