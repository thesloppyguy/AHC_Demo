import type { RouterClient } from "@orpc/server";
import { adminRouter } from "../modules/admin/router";
import { ahcRouter } from "../modules/ahc/router";
import { aiRouter } from "../modules/ai/router";
import { organizationsRouter } from "../modules/organizations/router";
import { paymentsRouter } from "../modules/payments/router";
import { usersRouter } from "../modules/users/router";
import { publicProcedure } from "./procedures";

export const router = publicProcedure
	// Prefix for openapi
	.prefix("/api")
	.router({
		admin: adminRouter,
		organizations: organizationsRouter,
		users: usersRouter,
		payments: paymentsRouter,
		ai: aiRouter,
		ahc: ahcRouter,
	});

export type ApiRouterClient = RouterClient<typeof router>;
