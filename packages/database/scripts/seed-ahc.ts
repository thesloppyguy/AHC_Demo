/**
 * Seeds the AHC demo tables from the CSVs in data/.
 *
 * Destructive: deletes existing AHC rows before inserting. Requires --confirm.
 *
 *   DATABASE_URL=... node packages/database/scripts/seed-ahc.ts --confirm
 *   node packages/database/scripts/seed-ahc.ts --dry-run   (no DB access)
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "../../api/modules/ahc/lib/csv.ts";
import { buildAhcDataset } from "../../api/modules/ahc/lib/dataset.ts";
import {
	addDays,
	ESCALATION_LADDER,
	escalationOwner,
} from "../../api/modules/ahc/lib/rules.ts";
import { type Prisma, PrismaClient } from "../prisma/generated/client/index.js";

const args = new Set(process.argv.slice(2));
const dataDir = join(process.cwd(), "data");
const load = (name: string) =>
	parseCsv(readFileSync(join(dataDir, name), "utf8"));

const dataset = buildAhcDataset({
	eligibilityRows: [
		...load("employee_and_spouse_health_check_eligibility_100.csv"),
		// Generated record for the signed-in demo user (EMP-1101).
		...load("current_user_eligibility.csv"),
	],
	staffRows: load("synthetic_staff_data_1000.csv"),
	slotRows: load("medical_center_slots.csv"),
});

const summary = {
	employees: dataset.employees.length,
	eligible: dataset.employees.filter((e) => e.isEligible).length,
	slots: dataset.slots.length,
	appointments: dataset.appointments.length,
	checkups: dataset.checkups.length,
	campRequests: dataset.campRequests.length,
	completions: dataset.employees.filter((e) => e.isCompleted).length,
	escalations: dataset.employees.reduce(
		(n, e) => n + e.escalations.length,
		0,
	),
	agentMessages: dataset.agentMessages.length,
	bills: dataset.bills.length,
	campPlans: dataset.campPlans.length,
	warnings: dataset.warnings,
};
console.log("AHC dataset:", JSON.stringify(summary, null, 2));

if (args.has("--dry-run")) process.exit(0);
if (!args.has("--confirm")) {
	console.error(
		"Refusing to run: this deletes existing AHC rows. Re-run with --confirm.",
	);
	process.exit(1);
}

const db = new PrismaClient();

const DECIDED = ["APPROVED", "PAID", "REJECTED"];
const CLAIM_STATES = ["SUBMITTED", "ACTION_REQUIRED", ...DECIDED];
const REVIEWER = "hr.ssc@corp-demo.com";

/** Bills, reports and the review timeline for the generated check-ups (dummy documents). */
async function seedClaims() {
	const names = new Map(
		dataset.employees.map((e) => [e.employeeId, e.fullName]),
	);
	const text = (t: string) => new Uint8Array(Buffer.from(t, "utf8"));
	const files: Prisma.AhcClaimFileCreateManyInput[] = [];
	const notes: Prisma.AhcClaimNoteCreateManyInput[] = [];
	const bills: Prisma.AhcBillDocumentCreateManyInput[] = [];
	const at = (iso: string, plusDays: number) =>
		new Date(addDays(iso, plusDays));

	for (const c of dataset.checkups) {
		const patient =
			c.subject === "SPOUSE"
				? (dataset.employees.find((e) => e.employeeId === c.employeeId)
						?.spouseName ?? "Spouse")
				: (names.get(c.employeeId) ?? "Employee");

		if (c.reportAvailable && c.reportConsentStatus === "GRANTED") {
			const body = `Health check-up report (demo)
Patient: ${patient}
Date: ${c.performedOn}
Provider: ${c.provider}
This is a dummy document. It holds no real clinical values.
`;
			files.push({
				checkupId: c.id,
				kind: "REPORT",
				name: `report-${c.performedOn}.txt`,
				mimeType: "text/plain",
				size: body.length,
				data: text(body),
				uploadedBy: c.provider,
				createdAt: at(c.performedOn, 1),
			});
		}

		if (
			c.paymentMode !== "REIMBURSEMENT" ||
			!CLAIM_STATES.includes(c.reimbursementStatus)
		) {
			continue;
		}
		const amount = c.reimbursementAmount ?? 0;
		const body = `${c.provider}
Health Check Receipt (demo)
Patient: ${patient}
Date: ${c.performedOn}
Package: ${c.packageTier.replace(/_/g, " ")}
Total INR ${amount.toLocaleString("en-IN")}
`;
		files.push({
			checkupId: c.id,
			kind: "BILL",
			name: `bill-${c.performedOn}.txt`,
			mimeType: "text/plain",
			size: body.length,
			data: text(body),
			uploadedBy: c.employeeId,
			createdAt: at(c.performedOn, 1),
		});
		bills.push({
			employeeId: c.employeeId,
			checkupId: c.id,
			provider: c.provider,
			billDate: new Date(c.performedOn),
			patientName: patient,
			amount,
			confidence: 0.93,
			status: "MATCHED",
			rawText: body,
		});
		notes.push({
			checkupId: c.id,
			author: "system",
			authorRole: "SYSTEM",
			kind: "SYSTEM",
			message:
				"Claim submitted. The bill was read clearly and is waiting for review.",
			createdAt: at(c.performedOn, 2),
		});
		if (c.actionRequest) {
			notes.push({
				checkupId: c.id,
				author: REVIEWER,
				authorRole: "ADMIN",
				kind: "ACTION_REQUEST",
				message: c.actionRequest,
				createdAt: at(c.performedOn, 4),
			});
		}
		if (DECIDED.includes(c.reimbursementStatus)) {
			notes.push({
				checkupId: c.id,
				author: REVIEWER,
				authorRole: "ADMIN",
				kind: "DECISION",
				message:
					c.reimbursementStatus === "REJECTED"
						? "Rejected: the bill is not covered under the AHC policy."
						: "Approved for reimbursement.",
				createdAt: at(c.performedOn, 5),
			});
		}
	}
	await db.ahcClaimFile.createMany({ data: files });
	await db.ahcClaimNote.createMany({ data: notes });
	await db.ahcBillDocument.createMany({ data: bills });
}

async function main() {
	// Children first, so foreign keys don't block deletes.
	await db.ahcAuditLog.deleteMany();
	await db.ahcCampRequest.deleteMany();
	await db.ahcClaimNote.deleteMany();
	await db.ahcClaimFile.deleteMany();
	await db.ahcCheckup.deleteMany();
	await db.ahcBillDocument.deleteMany();
	await db.ahcCampPlan.deleteMany();
	await db.ahcAgentMessage.deleteMany();
	await db.ahcEscalation.deleteMany();
	await db.ahcCompletionEvent.deleteMany();
	await db.ahcAppointment.deleteMany();
	await db.ahcEmployee.deleteMany();
	await db.ahcSlot.deleteMany();
	await db.ahcCycle.deleteMany();

	await db.ahcCycle.create({
		data: {
			label: dataset.cycle.label,
			windowStart: new Date(dataset.cycle.windowStart),
			windowEnd: new Date(dataset.cycle.windowEnd),
			demoDate: new Date(dataset.cycle.demoDate),
		},
	});

	// Ids are the natural keys so later steps can link without a lookup.
	await db.ahcSlot.createMany({
		data: dataset.slots.map((s) => ({
			id: `${s.centerId}|${s.slotDate}|${s.slotStart}`,
			centerId: s.centerId,
			diagnosticPartner: s.diagnosticPartner,
			city: s.city,
			slotDate: new Date(s.slotDate),
			slotStart: s.slotStart,
			capacity: s.capacity,
			bookedCount: s.bookedCount,
			isOpen: s.isOpen,
		})),
	});

	await db.ahcEmployee.createMany({
		data: dataset.employees.map((e) => ({
			id: e.employeeId,
			employeeId: e.employeeId,
			email: e.email,
			address: e.address,
			locality: e.locality,
			fullName: e.fullName,
			age: e.age,
			gender: e.gender,
			city: e.city,
			department: e.department,
			roleRiskCategory: e.roleRiskCategory,
			employmentStatus: e.employmentStatus,
			hireDate: new Date(e.hireDate),
			lastCheckupDate: e.lastCheckupDate
				? new Date(e.lastCheckupDate)
				: null,
			ic: e.ic,
			businessUnit: e.businessUnit,
			location: e.location,
			hrbpName: e.hrbpName,
			isEligible: e.isEligible,
			eligibilityRule: e.eligibilityRule,
			isStatutory40Plus: e.isStatutory40Plus,
			packageTier: e.packageTier,
			deliveryMode: e.deliveryMode,
			spouseName: e.spouseName,
			spouseAge: e.spouseAge,
			spouseEligible: e.spouseEligible,
			completionStatus: e.isCompleted ? "COMPLETED" : "OPEN",
		})),
	});

	await db.ahcAppointment.createMany({
		data: dataset.appointments.map((a) => ({
			employeeId: a.employeeId,
			subject: a.subject,
			provider: a.provider,
			providerNetwork: a.providerNetwork,
			paymentMode: a.paymentMode,
			slotId: a.slotKey,
			deliveryMode: a.deliveryMode,
			status: a.status,
			bookedBy: a.bookedBy,
			appointmentDate: a.appointmentDate
				? new Date(a.appointmentDate)
				: null,
			slotStart: a.slotStart,
			isCamp: a.isCamp,
			reimbursementStatus: a.reimbursementStatus,
			reimbursementAmount: a.reimbursementAmount,
			createdAt: new Date(a.bookedOn),
		})),
	});

	await db.ahcCheckup.createMany({
		data: dataset.checkups.map(({ actionRequest: _a, ...c }) => ({
			...c,
			performedOn: new Date(c.performedOn),
			reimbursementUpdatedOn: c.reimbursementUpdatedOn
				? new Date(c.reimbursementUpdatedOn)
				: null,
		})),
	});

	await seedClaims();

	await db.ahcCampRequest.createMany({ data: dataset.campRequests });

	const completed = dataset.employees.filter((e) => e.isCompleted);
	await db.ahcCompletionEvent.createMany({
		data: completed.map((e) => ({
			employeeId: e.employeeId,
			source: e.completionSource ?? "PROVIDER_FEED",
			provider: e.completionProvider,
			completedOn: new Date(
				e.completionRecordedOn ?? dataset.cycle.demoDate,
			),
			performedOn: e.completionPerformedOn
				? new Date(e.completionPerformedOn)
				: null,
			humanTouch: e.completionHumanTouch,
		})),
	});

	const escalations = dataset.employees.flatMap((e) =>
		e.escalations.map((level) => ({
			employeeId: e.employeeId,
			level,
			ownerRole: escalationOwner(level),
			// Fires at window start + the level's interval (15/30/45/60 days).
			triggeredOn: new Date(
				addDays(
					dataset.cycle.windowStart,
					ESCALATION_LADDER.find((s) => s.level === level)
						?.offsetDays ?? 0,
				),
			),
		})),
	);
	await db.ahcEscalation.createMany({ data: escalations });

	await db.ahcAgentMessage.createMany({
		data: dataset.agentMessages.map((m) => ({
			employeeId: m.employeeId,
			channel: m.channel,
			template: m.template,
			body: m.body,
			status: "SENT_SIMULATED",
		})),
	});

	await db.ahcBillDocument.createMany({
		data: dataset.bills.map((b) => ({
			employeeId: b.employeeId,
			provider: b.provider,
			billDate: new Date(b.billDate),
			patientName: b.patientName || null,
			amount: b.amount,
			confidence: b.confidence,
			status: b.confidence >= 0.8 ? "MATCHED" : "EXCEPTION",
			rawText: b.rawText,
		})),
	});

	await db.ahcCampPlan.createMany({
		data: dataset.campPlans.map((c) => ({
			siteName: c.siteName,
			city: c.city,
			pendingHeadcount: c.pendingHeadcount,
			proposedCenter: c.proposedCenter,
			proposedDate: new Date(c.proposedDate),
			odDays: c.odDays,
			rationale: c.rationale,
		})),
	});

	await db.ahcAuditLog.create({
		data: {
			actor: "system",
			action: "DEMO_SEEDED",
			detail: summary,
		},
	});
}

main()
	.then(() => console.log("AHC demo seeded."))
	.catch((err) => {
		console.error(err);
		process.exitCode = 1;
	})
	.finally(() => db.$disconnect());
