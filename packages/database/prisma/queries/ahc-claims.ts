import { db } from "../client";

/** Reimbursement statuses that need a reviewer's attention or the employee's reply. */
export const CLAIM_QUEUE_STATUSES = ["SUBMITTED", "ACTION_REQUIRED"];

export type ClaimFileInput = {
	kind: "BILL" | "REPORT";
	name: string;
	mimeType: string;
	data: Buffer;
};

/** File metadata only: the bytes are fetched one file at a time. */
const fileMeta = {
	id: true,
	kind: true,
	name: true,
	mimeType: true,
	size: true,
	uploadedBy: true,
	createdAt: true,
} as const;

const employeeBrief = {
	employeeId: true,
	fullName: true,
	email: true,
	city: true,
	ic: true,
	hrbpName: true,
	age: true,
	isStatutory40Plus: true,
} as const;

/**
 * Creates a reimbursement claim for a self-arranged check-up: the check-up
 * itself, the extracted bill, the uploaded files and the first timeline entry.
 */
export async function createAhcClaim(data: {
	employeeId: string;
	subject: "EMPLOYEE" | "SPOUSE";
	performedOn: Date;
	provider: string;
	packageTier: string;
	amount: number | null;
	today: Date;
	author: string;
	bill: {
		patientName: string | null;
		confidence: number;
		status: string;
		rawText: string;
	};
	files: ClaimFileInput[];
}) {
	return await db.$transaction(async (tx) => {
		const checkup = await tx.ahcCheckup.create({
			data: {
				employeeId: data.employeeId,
				subject: data.subject,
				year: data.performedOn.getUTCFullYear(),
				performedOn: data.performedOn,
				provider: data.provider,
				providerNetwork: "SELF",
				paymentMode: "REIMBURSEMENT",
				packageTier: data.packageTier,
				reportAvailable: false,
				reportConsentStatus: "NOT_REQUESTED",
				reimbursementStatus: "SUBMITTED",
				reimbursementAmount: data.amount,
				reimbursementUpdatedOn: data.today,
			},
		});
		await tx.ahcBillDocument.create({
			data: {
				employeeId: data.employeeId,
				checkupId: checkup.id,
				provider: data.provider,
				billDate: data.performedOn,
				patientName: data.bill.patientName,
				amount: data.amount,
				confidence: data.bill.confidence,
				status: data.bill.status,
				rawText: data.bill.rawText,
			},
		});
		if (data.files.length > 0) {
			await tx.ahcClaimFile.createMany({
				data: data.files.map((f) => ({
					checkupId: checkup.id,
					kind: f.kind,
					name: f.name,
					mimeType: f.mimeType,
					size: f.data.length,
					data: new Uint8Array(f.data),
					uploadedBy: data.author,
				})),
			});
		}
		await tx.ahcClaimNote.create({
			data: {
				checkupId: checkup.id,
				author: data.author,
				authorRole: "SYSTEM",
				kind: "SYSTEM",
				message:
					data.bill.status === "MATCHED"
						? "Claim submitted. The bill was read clearly and is waiting for review."
						: "Claim submitted. The bill could not be read clearly and needs a person to check it.",
			},
		});
		return checkup;
	});
}

/** Claims waiting on a reviewer or on the employee. Cashless visits never need approval. */
export async function listAhcClaimQueue() {
	return await db.ahcCheckup.findMany({
		where: {
			paymentMode: "REIMBURSEMENT",
			reimbursementStatus: { in: CLAIM_QUEUE_STATUSES },
		},
		orderBy: [{ reimbursementUpdatedOn: "asc" }, { performedOn: "asc" }],
		include: {
			employee: { select: employeeBrief },
			files: { select: fileMeta },
			notes: { select: { id: true, kind: true, createdAt: true } },
		},
	});
}

/** One claim with its full timeline, file list and linked bill. */
export async function getAhcClaim(id: string) {
	return await db.ahcCheckup.findUnique({
		where: { id },
		include: {
			employee: { select: employeeBrief },
			notes: { orderBy: { createdAt: "asc" } },
			files: { select: fileMeta, orderBy: { createdAt: "asc" } },
			bills: { orderBy: { createdAt: "desc" } },
		},
	});
}

/** A single file with its bytes, plus who owns it (for the access check). */
export async function getAhcClaimFile(id: string) {
	return await db.ahcClaimFile.findUnique({
		where: { id },
		include: {
			checkup: {
				select: {
					reportConsentStatus: true,
					employee: { select: { email: true } },
				},
			},
		},
	});
}

/**
 * Adds a timeline entry, and optionally moves the claim to a new status and
 * attaches more files, in one transaction.
 */
export async function addAhcClaimNote(data: {
	checkupId: string;
	author: string;
	authorRole: "ADMIN" | "EMPLOYEE";
	kind: "COMMENT" | "ACTION_REQUEST" | "REPLY" | "DECISION";
	message: string;
	newStatus?: string;
	today: Date;
	files?: ClaimFileInput[];
}) {
	return await db.$transaction(async (tx) => {
		const note = await tx.ahcClaimNote.create({
			data: {
				checkupId: data.checkupId,
				author: data.author,
				authorRole: data.authorRole,
				kind: data.kind,
				message: data.message,
			},
		});
		if (data.files && data.files.length > 0) {
			await tx.ahcClaimFile.createMany({
				data: data.files.map((f) => ({
					checkupId: data.checkupId,
					kind: f.kind,
					name: f.name,
					mimeType: f.mimeType,
					size: f.data.length,
					data: new Uint8Array(f.data),
					uploadedBy: data.author,
				})),
			});
		}
		if (data.newStatus) {
			await tx.ahcCheckup.update({
				where: { id: data.checkupId },
				data: {
					reimbursementStatus: data.newStatus,
					reimbursementUpdatedOn: data.today,
				},
			});
		}
		return note;
	});
}

/** The employee's email for a check-up (ownership check). */
export async function getAhcCheckupOwner(id: string) {
	return await db.ahcCheckup.findUnique({
		where: { id },
		select: {
			id: true,
			reimbursementStatus: true,
			paymentMode: true,
			employee: { select: { email: true, employeeId: true } },
		},
	});
}
