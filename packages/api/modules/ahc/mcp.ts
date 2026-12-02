import { timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import {
	cancelCheckup,
	getPerson,
	getSchedulingOptions,
	requestCamp,
	scheduleCheckup,
	setDoctorShareConsent,
} from "./people";

/**
 * MCP server for the LiveKit voice-agent workers (service-to-service).
 * Auth: `Authorization: Bearer $AHC_AGENT_API_KEY`. The worker passes the
 * `employeeId` it received in the dispatch metadata on every call, so the
 * server never acts on anyone but that employee.
 */

const AGENT_ACTOR = { email: "voice-agent@ahc.internal", by: "AGENT" } as const;

const employeeId = z
	.string()
	.describe("The caller's employeeId, from the dispatch metadata.");

const ok = (data: unknown) => ({
	content: [{ type: "text" as const, text: JSON.stringify(data) }],
});
const fail = (e: unknown) => ({
	isError: true,
	content: [
		{
			type: "text" as const,
			text: e instanceof Error ? e.message : "Request failed",
		},
	],
});
const run = async (fn: () => Promise<unknown>) => {
	try {
		return ok(await fn());
	} catch (e) {
		return fail(e);
	}
};

const FAQ = {
	cost: "HCL Healthcare, MediBuddy and Apollo are cashless networks: the employee pays nothing. A check-up at any other hospital is self-arranged: the employee pays, uploads the bill and claims a reimbursement. Reimbursement status only applies to self-arranged check-ups.",
	camps: "Instead of visiting a centre, employees can opt for an on-site camp in their area. A camp goes ahead once 10 people in the same locality have asked for it.",
	privacy:
		"The assistant only handles status, date, provider, consent and reimbursement status. It never sees clinical results. Reports are shared with the employee's doctor only with explicit consent.",
	scheduling:
		"Pick a nearby centre and slot, or opt for a camp. You can reschedule or cancel any time before the check-up is completed. A check-up already completed for the cycle cannot be rebooked.",
	eligibility:
		"Eligibility depends on age, role risk category and time since the last check-up. Call get_appointment_details for this employee's own eligibility and rule.",
};

function buildServer() {
	const server = new McpServer({ name: "ahc-agent-tools", version: "1.0.0" });

	server.registerTool(
		"get_ahc_info",
		{
			description:
				"General AHC FAQ content. topic: cost | camps | privacy | scheduling | eligibility.",
			inputSchema: { topic: z.enum(Object.keys(FAQ) as [keyof typeof FAQ, ...(keyof typeof FAQ)[]]) },
		},
		async ({ topic }) => ok({ topic, answer: FAQ[topic] }),
	);

	server.registerTool(
		"get_appointment_details",
		{
			description:
				"The employee's AHC record: eligibility, status, current appointment (date, time, provider, network, camp), spouse, camp request, history, doctor-share consent.",
			inputSchema: { employeeId },
		},
		async ({ employeeId }) =>
			run(async () => {
				const p = await getPerson(employeeId);
				if (!p) throw new Error("No AHC record for that employeeId.");
				return {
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
					spouseAppointment: p.spouseAppointment,
					asOf: p.demoDate,
				};
			}),
	);

	server.registerTool(
		"get_options",
		{
			description:
				"Nearby diagnostic centres (distance, network, open slots) and the camp option with current demand, for an address. Ask the user for their address or locality first.",
			inputSchema: { address: z.string() },
		},
		async ({ address }) => run(() => getSchedulingOptions(address)),
	);

	server.registerTool(
		"schedule_or_reschedule",
		{
			description:
				"Book, or move, the employee's check-up to a slotId from get_options. Only after the user has chosen the slot and confirmed.",
			inputSchema: { employeeId, slotId: z.string() },
		},
		async ({ employeeId, slotId }) =>
			run(() => scheduleCheckup(employeeId, slotId, AGENT_ACTOR)),
	);

	server.registerTool(
		"cancel_appointment",
		{
			description:
				"Cancel the employee's booked check-up (and any open camp request). Only after the user confirms.",
			inputSchema: { employeeId },
		},
		async ({ employeeId }) => run(() => cancelCheckup(employeeId, AGENT_ACTOR)),
	);

	server.registerTool(
		"request_camp",
		{
			description:
				"Opt the employee into an area camp instead of a centre visit. Pass address if it changed. Only after the user confirms.",
			inputSchema: { employeeId, address: z.string().optional() },
		},
		async ({ employeeId, address }) =>
			run(() => requestCamp(employeeId, address, AGENT_ACTOR)),
	);

	server.registerTool(
		"record_doctor_share_consent",
		{
			description:
				"Record whether the employee consents to share their report with their doctor. Call after the booking is made and the user has explicitly said yes or no.",
			inputSchema: { employeeId, consent: z.enum(["GRANTED", "DENIED"]) },
		},
		async ({ employeeId, consent }) =>
			run(() => setDoctorShareConsent(employeeId, consent, AGENT_ACTOR)),
	);

	return server;
}

function authorized(req: Request) {
	const key = process.env.AHC_AGENT_API_KEY;
	if (!key) return false;
	const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
	const a = Buffer.from(given);
	const b = Buffer.from(key);
	return a.length === b.length && timingSafeEqual(a, b);
}

/** Stateless Streamable-HTTP MCP handler (one server + transport per request). */
export async function handleAhcMcp(req: Request): Promise<Response> {
	if (!authorized(req)) {
		return new Response(JSON.stringify({ error: "Unauthorized" }), {
			status: 401,
			headers: { "content-type": "application/json" },
		});
	}
	const server = buildServer();
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true,
	});
	await server.connect(transport);
	return transport.handleRequest(req);
}
