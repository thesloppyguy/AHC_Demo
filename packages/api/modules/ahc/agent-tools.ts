import { tool } from "@repo/ai";
import { z } from "zod";
import { getPerson, getPersonByEmail, listPeople } from "./people";
import { getDashboardSummary } from "./service";

export type AgentActor = { email: string; role: string | null | undefined };

function buildSelfTools(actorEmail: string) {
	const me = async () => {
		const p = await getPersonByEmail(actorEmail);
		if (!p) {
			throw new Error(
				"No AHC employee record is linked to this account.",
			);
		}
		return p;
	};

	return {
		get_my_info: tool({
			description:
				"Get the signed-in user's AHC employee master profile and checkup history.",
			inputSchema: z.object({}),
			execute: async () => me(),
		}),
	};
}

function buildAdminTools() {
	return {
		get_dashboard_summary: tool({
			description:
				"Employee headcount and AHC history coverage by IC, business unit, and location.",
			inputSchema: z.object({}),
			execute: async () => getDashboardSummary(),
		}),
		list_people: tool({
			description: "Search the employee directory.",
			inputSchema: z.object({
				search: z.string().optional(),
				ic: z.string().optional(),
				businessUnit: z.string().optional(),
				ahcStatus: z
					.enum([
						"PENDING",
						"SCHEDULED",
						"COMPLETED",
						"NOT_ELIGIBLE",
					])
					.optional(),
				page: z.number().int().positive().optional(),
				pageSize: z.number().int().positive().max(100).optional(),
			}),
			execute: async (input) => listPeople(input),
		}),
		get_person: tool({
			description: "Get one employee master record by employeeId.",
			inputSchema: z.object({ employeeId: z.string() }),
			execute: async ({ employeeId }) => getPerson(employeeId),
		}),
	};
}

export function buildAhcAgentTools(actor: AgentActor) {
	const isAdmin = actor.role === "admin";
	return {
		...buildSelfTools(actor.email),
		...(isAdmin ? buildAdminTools() : {}),
	};
}

export const AHC_AGENT_SYSTEM_PROMPT = `You are the AHC (Annual Health Check-up) assistant.
For every user:
- You can look up the signed-in user's own employee master record (get_my_info). You cannot act for anyone else.
- Scheduling, camps, claims and reimbursements are not available in this employee-master phase.
- Never see or request clinical results. You only handle employee master fields and AHC history dates/providers.
Admins additionally have directory and dashboard tools (get_dashboard_summary, list_people, get_person). Non-admins asking for company-wide data or other people's data must be refused.
- Be concise. Use IDs and dates.
- Before answering a question about a person, call the matching tool. Do not guess.`;
