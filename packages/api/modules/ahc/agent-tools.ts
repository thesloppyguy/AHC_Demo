import { tool } from "@repo/ai";
import {
	countAhcAgentMessagesSince,
	createAhcAgentMessage,
	createAhcAuditLog,
	createAhcBillDocument,
	getAhcCampPlans,
	getAhcOpenSlotsInCity,
} from "@repo/database";
import { z } from "zod";
import { addDays } from "./lib/rules.ts";
import {
	cancelCheckup,
	getCampSuggestions,
	getPersonByEmail,
	getSchedulingOptions,
	requestCamp,
	scheduleCheckup,
} from "./people";
import { getDashboardSummary, listCases, loadCases } from "./service";

/** Max invites per employee per rolling 7 days (charter frequency cap). */
export const INVITE_FREQUENCY_CAP = 2;

const ACTOR = "agent";

/**
 * Tools for the AHC Completion Agent (F07) and camp / IDP helpers (F05, F11).
 * Nothing is sent externally: drafts are stored and audited. Clinical data is
 * never exposed; only status, date and provider.
 */
export type AgentActor = { email: string; role: string | null | undefined };

/** Self-service tools: scoped to the caller's own record (no employeeId input). */
function buildSelfTools(actorEmail: string) {
	const by = { email: actorEmail, by: "AGENT" as const };
	const me = async () => {
		const p = await getPersonByEmail(actorEmail);
		if (!p)
			throw new Error(
				"No AHC employee record is linked to this account.",
			);
		return p;
	};
	const safe = async <T>(fn: () => Promise<T>) => {
		try {
			return await fn();
		} catch (e) {
			return { error: e instanceof Error ? e.message : "Request failed" };
		}
	};
	const reschedule = async ({ slotId }: { slotId: string }) =>
		safe(async () => scheduleCheckup((await me()).employeeId, slotId, by));

	return {
		get_my_info: tool({
			description:
				"Get the signed-in user's own AHC record: eligibility, status, current appointment, history, reimbursement, spouse, camp request.",
			inputSchema: z.object({}),
			execute: async () =>
				safe(async () => {
					const p = await me();
					return {
						employeeId: p.employeeId,
						fullName: p.fullName,
						city: p.city,
						address: p.address,
						eligible: p.isEligible,
						eligibilityRule: p.eligibilityRule,
						status: p.statusLabel,
						nextDueOn: p.nextDueOn,
						package: p.packageTier,
						appointment: p.activeAppointment,
						campRequest: p.campRequest,
						spouse: p.spouse,
						history: p.history.map((h) => ({
							subject: h.subject,
							date: h.performedOn,
							provider: h.provider,
							network: h.providerNetwork,
							paymentMode: h.paymentMode,
							reportConsent: h.reportConsentStatus,
							reimbursement: h.reimbursementStatus,
						})),
						asOf: p.demoDate,
					};
				}),
		}),
		get_my_slots: tool({
			description:
				"Given the user's current address, return nearby diagnostic centres (with distance and open slots) and the camp option with current demand. Ask for the address first if you do not have it.",
			inputSchema: z.object({ address: z.string() }),
			execute: async ({ address }) => getSchedulingOptions(address),
		}),
		schedule_my_checkup: tool({
			description:
				"Book (or move) the user's own check-up to a slotId returned by get_my_slots. Only call after the user has chosen a slot and confirmed.",
			inputSchema: z.object({ slotId: z.string() }),
			execute: reschedule,
		}),
		reschedule_my_checkup: tool({
			description:
				"Reschedule the user's own check-up to a new slotId from get_my_slots. Only after the user confirms.",
			inputSchema: z.object({ slotId: z.string() }),
			execute: reschedule,
		}),
		cancel_my_checkup: tool({
			description:
				"Cancel the user's own booked check-up (and any open camp request). Only after the user confirms.",
			inputSchema: z.object({}),
			execute: async () =>
				safe(async () => cancelCheckup((await me()).employeeId, by)),
		}),
		request_camp: tool({
			description:
				"Opt the user into an on-site camp for their area instead of visiting a centre. Pass the address if it changed. Only after the user confirms.",
			inputSchema: z.object({ address: z.string().optional() }),
			execute: async ({ address }) =>
				safe(async () =>
					requestCamp((await me()).employeeId, address, by),
				),
		}),
	};
}

/** Admin-only KPI and deep-dive tools. */
function buildAdminTools(actorEmail: string) {
	return {
		get_kpis: tool({
			description:
				"Company-wide AHC KPIs: eligible, invited, booked, completed, completion rate, open escalations, funnel and IC rollup.",
			inputSchema: z.object({}),
			execute: async () => {
				const s = await getDashboardSummary();
				return {
					asOf: s.cycle.demoDate,
					kpis: s.kpis,
					funnel: s.funnel,
					icRollup: s.icRollup,
				};
			},
		}),
		camp_demand: tool({
			description:
				"Camp demand by locality: request counts vs the 10-person threshold, with rationale.",
			inputSchema: z.object({}),
			execute: async () => getCampSuggestions(),
		}),
		...buildOpsTools(actorEmail),
	};
}

function buildOpsTools(actorEmail: string) {
	return {
		find_cases: tool({
			description:
				"List AHC cases. Filter by statutory 40+ flag, status (open / booked / completed) or IC.",
			inputSchema: z.object({
				statutory40Only: z.boolean().optional(),
				status: z.enum(["open", "booked", "completed"]).optional(),
				ic: z.string().optional(),
				limit: z.number().int().min(1).max(25).optional(),
			}),
			execute: async (input) => {
				const rows = await listCases({
					...input,
					limit: input.limit ?? 10,
				});
				return rows.map((c) => ({
					employeeId: c.employeeId,
					fullName: c.fullName,
					age: c.age,
					ic: c.ic,
					city: c.city,
					status: c.statusLabel,
					statutory40Plus: c.isStatutory40Plus,
					escalations: c.escalations,
				}));
			},
		}),

		get_case: tool({
			description:
				"Get one employee's AHC status by employeeId (e.g. EMP-1001).",
			inputSchema: z.object({ employeeId: z.string() }),
			execute: async ({ employeeId }) => {
				const { cases, demoDate } = await loadCases();
				const c = cases.find((x) => x.employeeId === employeeId);
				if (!c) return { error: `No case ${employeeId}` };
				return {
					asOf: demoDate,
					employeeId: c.employeeId,
					fullName: c.fullName,
					age: c.age,
					ic: c.ic,
					city: c.city,
					eligible: c.isEligible,
					statutory40Plus: c.isStatutory40Plus,
					status: c.statusLabel,
					bookingStatus: c.bookingStatus,
					provider: c.provider,
					completionSource: c.completionSource,
					escalations: c.escalations,
				};
			},
		}),

		draft_invite: tool({
			description:
				"Draft a personal AHC invite (email or WhatsApp) with the AHC Hub link. Stored as a draft and audited; not sent. Respects the frequency cap.",
			inputSchema: z.object({
				employeeId: z.string(),
				channel: z.enum(["EMAIL", "WHATSAPP"]),
			}),
			execute: async ({ employeeId, channel }) => {
				const { cases, demoDate } = await loadCases();
				const c = cases.find((x) => x.employeeId === employeeId);
				if (!c) return { error: `No case ${employeeId}` };
				if (!c.isEligible) return { error: "Not eligible; no invite." };
				if (c.isCompleted) return { error: "Already completed." };

				const since = new Date(`${addDays(demoDate, -7)}T00:00:00Z`);
				const recent = await countAhcAgentMessagesSince({
					employeeId,
					since,
				});
				if (recent >= INVITE_FREQUENCY_CAP) {
					await createAhcAuditLog({
						actor: ACTOR,
						action: "INVITE_BLOCKED_FREQUENCY_CAP",
						subject: employeeId,
					});
					return {
						error: `Frequency cap reached (${INVITE_FREQUENCY_CAP} per 7 days). Escalate to HRBP if needed.`,
					};
				}

				const firstName = c.fullName.split(" ")[0];
				const body = `Hi ${firstName}, your Annual Health Check-up is due. Book your slot in the AHC Hub: one link, one sign-in, no separate provider apps.`;
				await createAhcAgentMessage({
					employeeId,
					channel,
					template: "AHC_INVITE_V1",
					body,
					status: "DRAFT",
				});
				await createAhcAuditLog({
					actor: ACTOR,
					action: "INVITE_DRAFTED",
					subject: employeeId,
					detail: { channel, requestedBy: actorEmail },
				});
				return { status: "DRAFT", channel, body };
			},
		}),

		suggest_slots: tool({
			description:
				"Find open medical-centre slots in a city from the demo date onward.",
			inputSchema: z.object({
				city: z.string(),
				limit: z.number().int().min(1).max(10).optional(),
			}),
			execute: async ({ city, limit }) => {
				const { demoDate } = await loadCases();
				const slots = await getAhcOpenSlotsInCity({
					city,
					fromDate: new Date(`${demoDate}T00:00:00Z`),
					limit: limit ?? 5,
				});
				return slots.map((s) => ({
					center: s.centerId,
					date: s.slotDate.toISOString().slice(0, 10),
					start: s.slotStart,
					free: s.capacity - s.bookedCount,
				}));
			},
		}),

		list_camp_plans: tool({
			description:
				"List remote-site camp plans awaiting L&T Medical Officer approval (F06).",
			inputSchema: z.object({}),
			execute: async () => {
				const plans = await getAhcCampPlans();
				return plans.map((p) => ({
					id: p.id,
					site: p.siteName,
					pendingHeadcount: p.pendingHeadcount,
					proposedCenter: p.proposedCenter,
					proposedDate:
						p.proposedDate?.toISOString().slice(0, 10) ?? null,
					odDays: p.odDays,
					rationale: p.rationale,
					status: p.status,
				}));
			},
		}),

		record_bill_extraction: tool({
			description:
				"Record the extracted fields from a self-arranged AHC bill (F11). Low confidence (<0.8) goes to the SSC exception queue (F12).",
			inputSchema: z.object({
				provider: z.string().nullable(),
				patientName: z.string().nullable(),
				billDate: z.string().nullable().describe("YYYY-MM-DD"),
				amount: z.number().nullable(),
				confidence: z.number().min(0).max(1),
				rawText: z.string(),
			}),
			execute: async (input) => {
				const status =
					input.confidence >= 0.8 ? "MATCHED" : "EXCEPTION";
				await createAhcBillDocument({
					employeeId: null,
					provider: input.provider,
					billDate: input.billDate ? new Date(input.billDate) : null,
					patientName: input.patientName,
					amount: input.amount,
					confidence: input.confidence,
					status,
					rawText: input.rawText,
				});
				await createAhcAuditLog({
					actor: ACTOR,
					action: "BILL_EXTRACTED",
					detail: { status, confidence: input.confidence },
				});
				return { status };
			},
		}),
	};
}

export function buildAhcAgentTools(actor: AgentActor) {
	const self = buildSelfTools(actor.email);
	return actor.role === "admin"
		? { ...self, ...buildAdminTools(actor.email) }
		: self;
}

export const AHC_AGENT_SYSTEM_PROMPT = `You are the AHC (Annual Health Check-up) assistant.
For every user:
- You can look up the signed-in user's own record (get_my_info) and schedule, reschedule or cancel THEIR OWN check-up. You cannot act for anyone else. If asked to, say you can only manage the user's own check-up.
- Scheduling flow: (1) ask for their current address if you do not have it, (2) call get_my_slots, (3) present the nearest centres with distance, provider network (HCL Healthcare, MediBuddy and Apollo are cashless; the employee pays nothing) and a few slots, plus the camp option and how many people have asked for one in their area (a camp needs 10), (4) let them pick a slot or the camp, (5) confirm in one line, then call schedule_my_checkup / reschedule_my_checkup / request_camp.
- Check-ups at a hospital outside these three networks are "self-arranged": the employee pays and uploads the bill to claim a reimbursement. Reimbursement status only applies to self-arranged check-ups; cashless ones have none.
- Never write (schedule, reschedule, cancel, camp) without an explicit user confirmation.
- Never see or request clinical results. You only handle status, date, provider, consent and reimbursement status.
Admins additionally have KPI and deep-dive tools (get_kpis, camp_demand, find_cases, get_case, suggest_slots, list_camp_plans, draft_invite, record_bill_extraction). Non-admins asking for company-wide data or other people's data must be refused.
- Be concise. Use IDs and dates. Say when data is dummy.
- Before answering a question about a person, call the matching tool. Do not guess.`;
