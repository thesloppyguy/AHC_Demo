import { ORPCError, type } from "@orpc/server";
import {
	createAhcAuditLog,
	markAhcEmployeeCompleted,
	setAhcDemoDate,
} from "@repo/database";
import { adminProcedure, protectedProcedure } from "../../orpc/procedures";
import { addDays } from "./lib/rules.ts";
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
	.input(type<{ slotId: string }>())
	.handler(async ({ input, context }) => {
		const me = await requireMe(context.user.email);
		return await scheduleCheckup(me.employeeId, input.slotId, {
			email: context.user.email,
			by: "HUMAN",
		}).catch(asError);
	});

const meCancel = protectedProcedure
	.route({
		method: "POST",
		path: "/ahc/me/cancel",
		tags: ["AHC"],
		summary: "Cancel my check-up",
	})
	.handler(async ({ context }) => {
		const me = await requireMe(context.user.email);
		return await cancelCheckup(me.employeeId, {
			email: context.user.email,
			by: "HUMAN",
		});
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
	.input(type<{ employeeId: string; slotId: string }>())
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
	.input(type<{ employeeId: string }>())
	.handler(
		async ({ input, context }) =>
			await cancelCheckup(input.employeeId, {
				email: context.user.email,
				by: "ADMIN",
			}),
	);

const adminCamps = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/admin/camps",
		tags: ["AHC"],
		summary: "Camp demand and suggestions",
	})
	.handler(async () => await getCampSuggestions());

export const ahcRouter = {
	me: {
		get: meGet,
		slots: meSlots,
		schedule: meSchedule,
		cancel: meCancel,
		requestCamp: meRequestCamp,
	},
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
	demo: {
		advanceClock,
		runProviderFeed,
	},
};
