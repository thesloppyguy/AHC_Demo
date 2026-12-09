import { ORPCError, type } from "@orpc/server";
import { adminProcedure, protectedProcedure } from "../../orpc/procedures";

export type UploadedFile = {
	name: string;
	mimeType: string;
	base64: string;
};

export function decodeClaimFiles(_files: UploadedFile[] | undefined) {
	return [];
}

const unavailable = () => {
	throw new ORPCError("NOT_FOUND", {
		message: "AHC claims are not available with the employee-master schema.",
	});
};

export const claimsRouter = {
	me: {
		claim: protectedProcedure
			.route({
				method: "GET",
				path: "/ahc/me/claim",
				tags: ["AHC"],
				summary: "Get claim detail (unavailable)",
			})
			.input(type<{ id: string }>())
			.handler(async () => unavailable()),
		claimReply: protectedProcedure
			.route({
				method: "POST",
				path: "/ahc/me/claim-reply",
				tags: ["AHC"],
				summary: "Reply to claim (unavailable)",
			})
			.input(type<{ id: string; body: string; files?: UploadedFile[] }>())
			.handler(async () => unavailable()),
	},
	approvals: {
		reimbursements: {
			list: adminProcedure
				.route({
					method: "GET",
					path: "/ahc/approvals/reimbursements",
					tags: ["AHC"],
					summary: "List reimbursements (unavailable)",
				})
				.handler(async () => []),
			get: adminProcedure
				.route({
					method: "GET",
					path: "/ahc/approvals/reimbursements/get",
					tags: ["AHC"],
					summary: "Get reimbursement (unavailable)",
				})
				.input(type<{ id: string }>())
				.handler(async () => unavailable()),
			decide: adminProcedure
				.route({
					method: "POST",
					path: "/ahc/approvals/reimbursements/decide",
					tags: ["AHC"],
					summary: "Decide reimbursement (unavailable)",
				})
				.input(
					type<{
						id: string;
						decision: string;
						amount?: number;
						note?: string;
					}>(),
				)
				.handler(async () => unavailable()),
		},
	},
	claims: {
		file: adminProcedure
			.route({
				method: "GET",
				path: "/ahc/claims/file",
				tags: ["AHC"],
				summary: "Get claim file (unavailable)",
			})
			.input(type<{ id: string }>())
			.handler(async () => unavailable()),
	},
};
