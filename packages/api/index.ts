import { OpenAPIGenerator } from "@orpc/openapi";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import { auth } from "@repo/auth";
import { config } from "@repo/config";
import { logger } from "@repo/logs";
import { webhookHandler as paymentsWebhookHandler } from "@repo/payments";
import { getBaseUrl } from "@repo/utils";
import { Scalar } from "@scalar/hono-api-reference";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger as honoLogger } from "hono/logger";
import { handleAhcAgentApi } from "./modules/ahc/agent-http";
import { handleAhcMcp } from "./modules/ahc/mcp";
import { mergeOpenApiSchemas } from "./lib/openapi-schema";
import { openApiHandler, rpcHandler } from "./orpc/handler";
import { router } from "./orpc/router";

export const app = new Hono()
	.basePath("/api")
	// Logger middleware
	.use(honoLogger((message, ...rest) => logger.log(message, ...rest)))
	// Cors middleware
	.use(
		cors({
			origin: getBaseUrl(),
			allowHeaders: ["Content-Type", "Authorization"],
			allowMethods: ["POST", "GET", "OPTIONS"],
			exposeHeaders: ["Content-Length"],
			maxAge: 600,
			credentials: true,
		}),
	)
	// Auth handler
	.on(["POST", "GET"], "/auth/**", (c) => auth.handler(c.req.raw))
	// OpenAPI schema endpoint
	.get("/openapi", async (c) => {
		const authSchema = await auth.api.generateOpenAPISchema();

		const appSchema = await new OpenAPIGenerator({
			schemaConverters: [new ZodToJsonSchemaConverter()],
		}).generate(router, {
			info: {
				title: `${config.appName} API`,
				version: "1.0.0",
			},
			servers: [
				{
					url: getBaseUrl(),
					description: "API server",
				},
			],
		});

		const mergedSchema = mergeOpenApiSchemas({
			authSchema: authSchema as any,
			appSchema: appSchema as any,
		});

		return c.json(mergedSchema);
	})
	.get("/orpc-openapi", async (c) => {
		const appSchema = await new OpenAPIGenerator({
			schemaConverters: [new ZodToJsonSchemaConverter()],
		}).generate(router, {
			info: {
				title: `${config.appName} API`,
				version: "1.0.0",
			},
		});

		return c.json(appSchema);
	})
	// Scalar API reference based on OpenAPI schema
	.get(
		"/docs",
		Scalar({
			theme: "saturn",
			url: "/api/openapi",
		}),
	)
	// MCP server for the AHC voice-agent workers (bearer-secret auth)
	.all("/mcp/ahc", (c) => handleAhcMcp(c.req.raw))
	// HTTP tools for the LiveKit voice agent (bearer-secret auth)
	.post("/ahc/agent/get-ahc-info", (c) => handleAhcAgentApi(c.req.raw))
	.post("/ahc/agent/get-appointment-details", (c) =>
		handleAhcAgentApi(c.req.raw),
	)
	.post("/ahc/agent/update-appointment-status", (c) =>
		handleAhcAgentApi(c.req.raw),
	)
	.post("/ahc/agent/submit-ahc-completion", (c) =>
		handleAhcAgentApi(c.req.raw),
	)
	.post("/ahc/agent/send-info-email", (c) => handleAhcAgentApi(c.req.raw))
	.post("/ahc/agent/update-call-recording", (c) =>
		handleAhcAgentApi(c.req.raw),
	)
	.post("/ahc/agent/finalize-call-log", (c) => handleAhcAgentApi(c.req.raw))
	// Payments webhook handler
	.post("/webhooks/payments", (c) => paymentsWebhookHandler(c.req.raw))
	// Health check
	.get("/health", (c) => c.text("OK"))
	// oRPC handlers (for RPC and OpenAPI)
	.use("*", async (c, next) => {
		const context = {
			headers: c.req.raw.headers,
		};

		const isRpc = c.req.path.includes("/rpc/");

		const handler = isRpc ? rpcHandler : openApiHandler;

		const prefix = isRpc ? "/api/rpc" : "/api";

		const { matched, response } = await handler.handle(c.req.raw, {
			prefix,
			context,
		});

		if (matched) {
			return c.newResponse(response.body, response);
		}

		await next();
	});

export {
	AHC_AGENT_SYSTEM_PROMPT,
	buildAhcAgentTools,
} from "./modules/ahc/agent-tools";
export { runAhcAgent } from "./modules/ahc/agent";
export type { PersonView } from "./modules/ahc/people";
