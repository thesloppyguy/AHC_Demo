import { ORPCError, type } from "@orpc/server";
import {
	addAhcClaimNote,
	type ClaimFileInput,
	createAhcAuditLog,
	getAhcCheckupOwner,
	getAhcClaim,
	getAhcClaimFile,
	listAhcClaimQueue,
} from "@repo/database";
import { adminProcedure, protectedProcedure } from "../../orpc/procedures";
import { loadCases } from "./service";

const iso = (d: Date | null | undefined) =>
	d ? d.toISOString().slice(0, 10) : null;

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_FILES = 5;

export type UploadedFile = {
	name: string;
	mimeType: string;
	/** Base64 of the file bytes. */
	base64: string;
};

/** Decodes and checks uploaded files (count, size, type) before they are stored. */
export function decodeClaimFiles(
	files: UploadedFile[] | undefined,
	kind: ClaimFileInput["kind"] = "BILL",
): ClaimFileInput[] {
	const list = files ?? [];
	if (list.length > MAX_FILES) {
		throw new ORPCError("BAD_REQUEST", {
			message: `You can attach up to ${MAX_FILES} files.`,
		});
	}
	return list.map((f) => {
		const data = Buffer.from(f.base64, "base64");
		if (data.length === 0 || data.length > MAX_FILE_BYTES) {
			throw new ORPCError("BAD_REQUEST", {
				message: `${f.name} must be between 1 byte and 5 MB.`,
			});
		}
		return {
			kind,
			name: f.name.slice(0, 200),
			mimeType: f.mimeType || "application/octet-stream",
			data,
		};
	});
}

type ClaimDetail = NonNullable<Awaited<ReturnType<typeof getAhcClaim>>>;

/** Shared shape for the reviewer drawer and the employee drawer. */
function claimView(c: ClaimDetail) {
	return {
		id: c.id,
		subject: c.subject,
		year: c.year,
		performedOn: iso(c.performedOn),
		provider: c.provider,
		providerNetwork: c.providerNetwork,
		paymentMode: c.paymentMode,
		packageTier: c.packageTier,
		reportAvailable: c.reportAvailable,
		reportConsentStatus: c.reportConsentStatus,
		reimbursementStatus: c.reimbursementStatus,
		reimbursementAmount: c.reimbursementAmount,
		reimbursementUpdatedOn: iso(c.reimbursementUpdatedOn),
		employee: {
			employeeId: c.employee.employeeId,
			fullName: c.employee.fullName,
			city: c.employee.city,
			ic: c.employee.ic,
			hrbpName: c.employee.hrbpName,
			age: c.employee.age,
			isStatutory40Plus: c.employee.isStatutory40Plus,
		},
		notes: c.notes.map((n) => ({
			id: n.id,
			author: n.author,
			authorRole: n.authorRole,
			kind: n.kind,
			message: n.message,
			createdAt: n.createdAt.toISOString(),
		})),
		files: c.files.map((f) => ({
			id: f.id,
			kind: f.kind,
			name: f.name,
			mimeType: f.mimeType,
			size: f.size,
			createdAt: f.createdAt.toISOString(),
			// Reports open only with the employee's consent.
			locked: f.kind === "REPORT" && c.reportConsentStatus !== "GRANTED",
		})),
		bills: c.bills.map((b) => ({
			id: b.id,
			provider: b.provider,
			billDate: iso(b.billDate),
			amount: b.amount,
			confidence: b.confidence,
			status: b.status,
			rawText: b.rawText,
		})),
	};
}

export type ClaimView = ReturnType<typeof claimView>;

async function today() {
	const { demoDate } = await loadCases();
	return new Date(`${demoDate}T00:00:00Z`);
}

const approvalsList = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/approvals/reimbursements",
		tags: ["AHC"],
		summary: "Reimbursement claims waiting on a reviewer or the employee",
	})
	.handler(async () => {
		const rows = await listAhcClaimQueue();
		return rows.map((c) => ({
			id: c.id,
			subject: c.subject,
			performedOn: iso(c.performedOn),
			provider: c.provider,
			packageTier: c.packageTier,
			amount: c.reimbursementAmount,
			status: c.reimbursementStatus,
			submittedOn: iso(c.reimbursementUpdatedOn),
			fileCount: c.files.filter((f) => f.kind === "BILL").length,
			hasReport: c.files.some((f) => f.kind === "REPORT"),
			noteCount: c.notes.length,
			employee: {
				employeeId: c.employee.employeeId,
				fullName: c.employee.fullName,
				city: c.employee.city,
				isStatutory40Plus: c.employee.isStatutory40Plus,
			},
		}));
	});

const approvalsGet = adminProcedure
	.route({
		method: "GET",
		path: "/ahc/approvals/reimbursements/{id}",
		tags: ["AHC"],
		summary: "One reimbursement claim with files, bill and timeline",
	})
	.input(type<{ id: string }>())
	.handler(async ({ input }) => {
		const c = await getAhcClaim(input.id);
		if (!c)
			throw new ORPCError("NOT_FOUND", { message: "Claim not found" });
		return claimView(c);
	});

type Decision = "APPROVE" | "REJECT" | "REQUEST_INFO" | "COMMENT";

const approvalsDecide = adminProcedure
	.route({
		method: "POST",
		path: "/ahc/approvals/reimbursements/decide",
		tags: ["AHC"],
		summary: "Approve, reject, ask for more information, or comment",
	})
	.input(type<{ id: string; decision: Decision; message?: string }>())
	.handler(async ({ input, context }) => {
		const message = (input.message ?? "").trim();
		if (input.decision !== "APPROVE" && !message) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					input.decision === "REJECT"
						? "Give the employee a reason for rejecting."
						: "Write a comment first.",
			});
		}
		const owner = await getAhcCheckupOwner(input.id);
		if (!owner)
			throw new ORPCError("NOT_FOUND", { message: "Claim not found" });
		if (owner.paymentMode !== "REIMBURSEMENT") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Cashless visits do not need approval.",
			});
		}

		const plan = {
			APPROVE: {
				kind: "DECISION",
				newStatus: "APPROVED",
				text: message || "Approved for reimbursement.",
			},
			REJECT: { kind: "DECISION", newStatus: "REJECTED", text: message },
			REQUEST_INFO: {
				kind: "ACTION_REQUEST",
				newStatus: "ACTION_REQUIRED",
				text: message,
			},
			COMMENT: { kind: "COMMENT", newStatus: undefined, text: message },
		}[input.decision] as {
			kind: "COMMENT" | "ACTION_REQUEST" | "DECISION";
			newStatus: string | undefined;
			text: string;
		};

		await addAhcClaimNote({
			checkupId: input.id,
			author: context.user.email,
			authorRole: "ADMIN",
			kind: plan.kind,
			message: plan.text,
			newStatus: plan.newStatus,
			today: await today(),
		});
		await createAhcAuditLog({
			actor: context.user.email,
			action: `CLAIM_${input.decision}`,
			subject: owner.employee.employeeId,
			detail: { checkupId: input.id },
		});
		return { status: plan.newStatus ?? owner.reimbursementStatus };
	});

/** The signed-in employee's own claim, with the reviewer's comments. */
const meClaim = protectedProcedure
	.route({
		method: "GET",
		path: "/ahc/me/claims/{id}",
		tags: ["AHC"],
		summary: "My reimbursement claim with its timeline",
	})
	.input(type<{ id: string }>())
	.handler(async ({ input, context }) => {
		const c = await getAhcClaim(input.id);
		if (!c || c.employee.email !== context.user.email) {
			throw new ORPCError("NOT_FOUND", { message: "Claim not found" });
		}
		return claimView(c);
	});

const meClaimReply = protectedProcedure
	.route({
		method: "POST",
		path: "/ahc/me/claims/reply",
		tags: ["AHC"],
		summary: "Reply to a request for more information, with extra files",
	})
	.input(type<{ id: string; message: string; files?: UploadedFile[] }>())
	.handler(async ({ input, context }) => {
		const message = input.message.trim();
		if (!message) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Write a short reply first.",
			});
		}
		const owner = await getAhcCheckupOwner(input.id);
		if (!owner || owner.employee.email !== context.user.email) {
			throw new ORPCError("NOT_FOUND", { message: "Claim not found" });
		}
		if (owner.reimbursementStatus !== "ACTION_REQUIRED") {
			throw new ORPCError("BAD_REQUEST", {
				message: "This claim is not waiting for anything from you.",
			});
		}
		await addAhcClaimNote({
			checkupId: input.id,
			author: context.user.email,
			authorRole: "EMPLOYEE",
			kind: "REPLY",
			message,
			newStatus: "SUBMITTED",
			today: await today(),
			files: decodeClaimFiles(input.files),
		});
		await createAhcAuditLog({
			actor: context.user.email,
			action: "CLAIM_REPLY",
			subject: owner.employee.employeeId,
			detail: { checkupId: input.id },
		});
		return { status: "SUBMITTED" as const };
	});

/** One file's bytes, for the preview. Admins see all; employees only their own. */
const claimFile = protectedProcedure
	.route({
		method: "GET",
		path: "/ahc/claims/files/{id}",
		tags: ["AHC"],
		summary: "Download one claim file (base64) for preview",
	})
	.input(type<{ id: string }>())
	.handler(async ({ input, context }) => {
		const f = await getAhcClaimFile(input.id);
		if (!f) throw new ORPCError("NOT_FOUND", { message: "File not found" });
		const isAdmin = context.user.role === "admin";
		const isOwner = f.checkup.employee.email === context.user.email;
		if (!isAdmin && !isOwner) {
			throw new ORPCError("NOT_FOUND", { message: "File not found" });
		}
		if (
			f.kind === "REPORT" &&
			f.checkup.reportConsentStatus !== "GRANTED"
		) {
			throw new ORPCError("FORBIDDEN", {
				message:
					"The employee has not given consent to open this report.",
			});
		}
		if (isAdmin && !isOwner) {
			await createAhcAuditLog({
				actor: context.user.email,
				action: f.kind === "REPORT" ? "REPORT_VIEWED" : "BILL_VIEWED",
				detail: { fileId: f.id, checkupId: f.checkupId },
			});
		}
		return {
			name: f.name,
			mimeType: f.mimeType,
			base64: Buffer.from(f.data).toString("base64"),
		};
	});

export const claimsRouter = {
	me: { claim: meClaim, claimReply: meClaimReply },
	approvals: {
		reimbursements: {
			list: approvalsList,
			get: approvalsGet,
			decide: approvalsDecide,
		},
	},
	claims: { file: claimFile },
};
