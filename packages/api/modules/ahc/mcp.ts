import { timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { getPerson } from "./people";

/**
 * MCP server for the LiveKit voice-agent workers (service-to-service).
 * Auth: `Authorization: Bearer $AHC_AGENT_API_KEY`.
 */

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
	cost: "AHC history is synced from MyHealth. Cost and network rules will return once scheduling is re-enabled.",
	camps: "Camp planning is not available in the employee-master phase.",
	privacy:
		"The assistant only handles employee master fields and AHC history (date, hospital, city, source). It never sees clinical results.",
	scheduling:
		"Scheduling is not available in the employee-master phase. Ask HR or use My Health for synced history.",
	eligibility:
		"Eligibility rules are not computed in the employee-master phase. Use get_appointment_details for the employee's profile and history.",
};

function buildServer() {
	const server = new McpServer({ name: "ahc-agent-tools", version: "1.0.0" });

	server.registerTool(
		"get_ahc_info",
		{
			description:
				"General AHC FAQ content. topic: cost | camps | privacy | scheduling | eligibility.",
			inputSchema: {
				topic: z.enum(
					Object.keys(FAQ) as [keyof typeof FAQ, ...(keyof typeof FAQ)[]],
				),
			},
		},
		async ({ topic }) => ok({ topic, answer: FAQ[topic] }),
	);

	server.registerTool(
		"get_appointment_details",
		{
			description:
				"The employee's master profile and AHC history from Myzone sync.",
			inputSchema: { employeeId },
		},
		async ({ employeeId: id }) =>
			run(async () => {
				const p = await getPerson(id);
				if (!p) throw new Error("No AHC record for that employeeId.");
				return {
					fullName: p.fullName,
					employeeId: p.employeeId,
					ic: p.ic,
					icDescription: p.icDescription,
					businessUnit: p.businessUnitDescription,
					baseLocation: p.baseLocationDescription,
					hrmanagerName: p.hrmanagerName,
					lastCheckupDate: p.lastCheckupDate,
					latestAppointment: p.latestAppointment,
					history: p.history,
					voiceStatus: p.voiceStatus,
				};
			}),
	);

	return server;
}

function authorized(req: Request) {
	const key = process.env.AHC_AGENT_API_KEY;
	if (!key) return false;
	const given =
		req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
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
