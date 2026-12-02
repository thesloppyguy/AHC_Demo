/**
 * Builds the AHC demo dataset from the CSVs in `data/` (pure, no I/O).
 * The seed script in packages/database/scripts/seed-ahc.ts persists the result.
 *
 * Dummy-data assumptions (documented in the UI):
 *  - Staff CSV rows are joined to eligibility rows by index (EMP-1001 <-> row 1),
 *    because the names do not match. This gives IC / BU / location / HRBP.
 *  - Completion source, bill samples, agent messages and camp sites are
 *    synthesised with a fixed PRNG so the demo is repeatable.
 */

import { LOCALITIES } from "./geo.ts";
import {
	AHC_WINDOW_START,
	DEMO_DATE,
	type EligibilityRule,
	type EscalationLevel,
	evaluateEligibility,
	triggeredEscalations,
} from "./rules.ts";

export type CsvRow = Record<string, string>;

export type EmployeeSeed = {
	employeeId: string;
	email: string;
	address: string;
	locality: string;
	fullName: string;
	age: number;
	gender: string;
	city: string;
	department: string;
	roleRiskCategory: string;
	employmentStatus: string;
	hireDate: string;
	lastCheckupDate: string | null;
	ic: string;
	businessUnit: string;
	location: string;
	hrbpName: string;
	isEligible: boolean;
	eligibilityRule: EligibilityRule;
	isStatutory40Plus: boolean;
	packageTier: string | null;
	deliveryMode: string | null;
	spouseName: string | null;
	spouseAge: number | null;
	spouseEligible: boolean;
	bookingStatus: string;
	invited: boolean;
	isBooked: boolean;
	isCompleted: boolean;
	completionSource: "PROVIDER_FEED" | "BILL_IDP" | "SSC_MAKER_CHECKER" | null;
	completionProvider: string | null;
	completionHumanTouch: boolean;
	escalations: EscalationLevel[];
};

export type SlotSeed = {
	centerId: string;
	diagnosticPartner: string;
	city: string;
	slotDate: string;
	slotStart: string;
	capacity: number;
	bookedCount: number;
	isOpen: boolean;
};

export type AppointmentSeed = {
	employeeId: string;
	subject: "EMPLOYEE" | "SPOUSE";
	provider: string;
	slotKey: string | null;
	deliveryMode: string;
	status: string;
	bookedBy: "HUMAN" | "AGENT" | "PROVIDER_FEED";
	appointmentDate: string | null;
	slotStart: string | null;
	isCamp: boolean;
	reimbursementStatus: string;
	reimbursementAmount: number | null;
};

export type CheckupSeed = {
	employeeId: string;
	subject: "EMPLOYEE" | "SPOUSE";
	year: number;
	performedOn: string;
	provider: string;
	packageTier: string;
	reportAvailable: boolean;
	reportConsentStatus: string;
	reimbursementStatus: string;
	reimbursementAmount: number | null;
	reimbursementUpdatedOn: string | null;
};

export type CampRequestSeed = {
	employeeId: string;
	city: string;
	locality: string;
};

export type AgentMessageSeed = {
	employeeId: string;
	channel: "EMAIL" | "WHATSAPP";
	template: string;
	body: string;
};

export type BillSeed = {
	employeeId: string | null;
	provider: string;
	billDate: string;
	patientName: string;
	amount: number;
	confidence: number;
	rawText: string;
};

export type CampPlanSeed = {
	siteName: string;
	city: string;
	pendingHeadcount: number;
	proposedCenter: string;
	proposedDate: string;
	odDays: number;
	rationale: string;
};

export type AhcDataset = {
	cycle: {
		label: string;
		windowStart: string;
		windowEnd: string;
		demoDate: string;
	};
	employees: EmployeeSeed[];
	slots: SlotSeed[];
	appointments: AppointmentSeed[];
	checkups: CheckupSeed[];
	campRequests: CampRequestSeed[];
	agentMessages: AgentMessageSeed[];
	bills: BillSeed[];
	campPlans: CampPlanSeed[];
	/** Data-quality notes gathered during the build (shown by the seed script). */
	warnings: string[];
};

/** Mulberry32: small deterministic PRNG so the demo data is repeatable. */
export function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Logins that map to a seeded employee record (demo). */
const LOGIN_EMAILS: Record<string, string> = {
	"EMP-1101": "sahil@lokibots.com",
};

/** Demo hotspots: where staff cluster and ask for camps (Mumbai exceeds the threshold). */
const HOTSPOT: Record<string, { locality: string; share: number }> = {
	Bengaluru: { locality: "Whitefield", share: 0.7 },
	Mumbai: { locality: "Thane", share: 1 },
	Pune: { locality: "Hinjewadi", share: 0.5 },
	Delhi: { locality: "Dwarka", share: 0.45 },
	Hyderabad: { locality: "Kukatpally", share: 0.4 },
	Chennai: { locality: "OMR Sholinganallur", share: 0.4 },
	Kochi: { locality: "Kakkanad", share: 0.4 },
};

const PACKAGE_PRICE: Record<string, number> = {
	Comprehensive_Executive: 4200,
	Basic_Preventive: 3650,
	Occupational_Hazard_Panel: 3000,
};
const PROVIDERS = [
	"Apollo Diagnostics",
	"Thyrocare Wellness",
	"SRL Diagnostics",
	"Metropolis Healthcare",
	"Dr Lal PathLabs",
];

function pick<T>(rand: () => number, items: readonly T[]): T {
	return items[Math.floor(rand() * items.length)] as T;
}

function weighted(
	rand: () => number,
	options: ReadonlyArray<[string, number]>,
): string {
	const total = options.reduce((n, [, w]) => n + w, 0);
	let roll = rand() * total;
	for (const [value, w] of options) {
		roll -= w;
		if (roll <= 0) return value;
	}
	return options[0][0];
}

const REIMBURSEMENT_MIX: ReadonlyArray<[string, number]> = [
	["PAID", 40],
	["APPROVED", 15],
	["SUBMITTED", 15],
	["PENDING", 15],
	["REJECTED", 5],
	["NOT_APPLICABLE", 10],
];
const CONSENT_MIX: ReadonlyArray<[string, number]> = [
	["GRANTED", 45],
	["NOT_REQUESTED", 25],
	["REQUESTED", 20],
	["DENIED", 10],
];

const NULL = (v: string | undefined) =>
	v === undefined || v === "" || v === "NULL" ? null : v;

const SLOT_KEY = (centerId: string, date: string, start: string) =>
	`${centerId}|${date}|${start}`;

const BOOKED_STATUSES = new Set([
	"Confirmed",
	"Completed",
	"Pending_Slot_Confirmation",
	"Reschedule_Requested",
]);
const INVITED_STATUSES = new Set([
	...BOOKED_STATUSES,
	"Pending_Employee_Action",
]);

export function buildAhcDataset(input: {
	eligibilityRows: CsvRow[];
	staffRows: CsvRow[];
	slotRows: CsvRow[];
}): AhcDataset {
	const rand = mulberry32(42);
	const warnings: string[] = [];

	// Slots keyed by center/date/start, and a center -> first-slot lookup.
	const slotMap = new Map<string, SlotSeed>();
	for (const r of input.slotRows) {
		const key = SLOT_KEY(r.center_id, r.appointment_date, r.slot_start);
		if (slotMap.has(key)) continue;
		slotMap.set(key, {
			centerId: r.center_id,
			diagnosticPartner: r.diagnostic_partner,
			city: r.city,
			slotDate: r.appointment_date,
			slotStart: r.slot_start,
			capacity: Number(r.slot_capacity),
			bookedCount: Number(r.booked_count),
			isOpen: r.is_open === "True",
		});
	}
	const slots = [...slotMap.values()];
	const centerIdByPartner = new Map<string, string>();
	for (const s of slots) {
		if (!centerIdByPartner.has(s.diagnosticPartner))
			centerIdByPartner.set(s.diagnosticPartner, s.centerId);
	}

	const employees: EmployeeSeed[] = [];
	const appointments: AppointmentSeed[] = [];
	const checkups: CheckupSeed[] = [];
	const campRequests: CampRequestSeed[] = [];
	const agentMessages: AgentMessageSeed[] = [];
	const usedEmails = new Set<string>();

	input.eligibilityRows.forEach((r, index) => {
		const staff = input.staffRows[index];
		if (!staff) warnings.push(`No staff row for ${r.employee_id}`);

		const lastCheckupDate = NULL(r.last_checkup_date);
		const eligibility = evaluateEligibility({
			age: Number(r.age),
			hireDate: r.hire_date,
			employmentStatus: r.employment_status,
			roleRiskCategory: r.role_risk_category,
			lastCheckupDate,
		});
		if (eligibility.isEligible !== (r.is_eligible === "True")) {
			warnings.push(
				`${r.employee_id}: eligibility differs from source label`,
			);
		}

		const bookingStatus = r.booking_status;
		const isEligible = eligibility.isEligible;
		const isBooked = isEligible && BOOKED_STATUSES.has(bookingStatus);
		const isCompleted = isEligible && bookingStatus === "Completed";
		const invited = isEligible && INVITED_STATUSES.has(bookingStatus);

		// Completion source: feed (no touch), bill IDP (touch if low confidence),
		// or SSC maker-checker (always touched).
		let completionSource: EmployeeSeed["completionSource"] = null;
		let completionHumanTouch = false;
		if (isCompleted) {
			const roll = rand();
			if (roll < 0.6) {
				completionSource = "PROVIDER_FEED";
			} else if (roll < 0.85) {
				completionSource = "BILL_IDP";
			} else {
				completionSource = "SSC_MAKER_CHECKER";
				completionHumanTouch = true;
			}
		}
		const completionProvider = isCompleted
			? (NULL(r.diagnostic_partner) ?? "Provider (self-arranged)")
			: null;

		const escalations = isCompleted
			? []
			: triggeredEscalations(
					{
						isBooked,
						isCompleted,
						isStatutory40Plus: eligibility.isStatutory40Plus,
					},
					AHC_WINDOW_START,
					DEMO_DATE,
				);

		const cityLocalities = LOCALITIES.filter((l) => l.city === r.city);
		const hotspot = HOTSPOT[r.city];
		const isHotspot = Boolean(hotspot) && rand() < (hotspot?.share ?? 0);
		const locality =
			(isHotspot
				? cityLocalities.find((l) => l.locality === hotspot?.locality)
				: undefined) ??
			pick(rand, cityLocalities.length ? cityLocalities : LOCALITIES);
		const slug = r.full_name
			.toLowerCase()
			.replace(/[^a-z ]/g, "")
			.trim()
			.replace(/\s+/g, ".");
		let email = LOGIN_EMAILS[r.employee_id] ?? `${slug}@corp-demo.com`;
		if (usedEmails.has(email))
			email = `${slug}.${r.employee_id.slice(-4)}@corp-demo.com`;
		usedEmails.add(email);

		const employee: EmployeeSeed = {
			employeeId: r.employee_id,
			email,
			address: `${10 + Math.floor(rand() * 90)}, ${locality.locality}, ${locality.city}`,
			locality: locality.locality,
			fullName: r.full_name,
			age: Number(r.age),
			gender: r.gender,
			city: r.city,
			department: r.department,
			roleRiskCategory: r.role_risk_category,
			employmentStatus: r.employment_status,
			hireDate: r.hire_date,
			lastCheckupDate,
			ic: staff?.IC ?? "Unassigned",
			businessUnit: staff?.BU ?? "Unassigned",
			location: staff?.Location ?? r.city,
			hrbpName: staff?.["HR Name"] ?? "Unassigned",
			isEligible,
			eligibilityRule: eligibility.rule,
			isStatutory40Plus: eligibility.isStatutory40Plus,
			packageTier: NULL(r.package_tier),
			deliveryMode: NULL(r.delivery_mode),
			spouseName: NULL(r.spouse_name),
			spouseAge: NULL(r.spouse_age)
				? Math.trunc(Number(r.spouse_age))
				: null,
			spouseEligible: r.spouse_is_eligible === "True",
			bookingStatus,
			invited,
			isBooked,
			isCompleted,
			completionSource,
			completionProvider,
			completionHumanTouch,
			escalations,
		};
		employees.push(employee);

		if (invited) {
			const channel: "EMAIL" | "WHATSAPP" =
				rand() < 0.5 ? "EMAIL" : "WHATSAPP";
			agentMessages.push({
				employeeId: r.employee_id,
				channel,
				template: "AHC_INVITE_V1",
				body: `Hi ${r.full_name.split(" ")[0]}, your Annual Health Check-up is due. Book your slot in the AHC Hub: one link, no separate app logins.`,
			});
		}

		if (isBooked || isCompleted) {
			const partner = NULL(r.diagnostic_partner);
			const slotStart = NULL(r.appointment_slot);
			const apptDate = NULL(r.appointment_date);
			const slotKey =
				partner && apptDate && slotStart
					? SLOT_KEY(
							centerIdByPartner.get(partner) ?? "",
							apptDate,
							slotStart,
						)
					: null;
			appointments.push({
				employeeId: r.employee_id,
				subject: "EMPLOYEE",
				provider: partner ?? "Unassigned",
				slotKey: slotKey && slotMap.has(slotKey) ? slotKey : null,
				deliveryMode: NULL(r.delivery_mode) ?? "Center_Visit",
				status: bookingStatus.toUpperCase(),
				bookedBy: isCompleted ? "PROVIDER_FEED" : "AGENT",
				appointmentDate: apptDate,
				slotStart,
				isCamp: NULL(r.delivery_mode) === "Onsite_Camp",
				reimbursementStatus: isCompleted
					? weighted(rand, [
							["PENDING", 30],
							["SUBMITTED", 30],
							["APPROVED", 25],
							["PAID", 15],
						])
					: "NOT_APPLICABLE",
				reimbursementAmount: isCompleted
					? (PACKAGE_PRICE[NULL(r.package_tier) ?? ""] ?? 3650)
					: null,
			});
		}

		// Camp requests: eligible, open people who chose an onsite camp, or ~20% of others.
		const wantsCamp =
			isEligible &&
			!isCompleted &&
			(NULL(r.delivery_mode) === "Onsite_Camp" ||
				(isHotspot &&
					(r.city === "Bengaluru" ||
						r.city === "Mumbai" ||
						rand() < 0.6)));
		if (wantsCamp) {
			campRequests.push({
				employeeId: r.employee_id,
				city: r.city,
				locality: locality.locality,
			});
		}

		// Previous check-ups (history): last known one plus up to two earlier.
		const history = (
			subject: "EMPLOYEE" | "SPOUSE",
			last: string | null,
			tier: string | null,
		) => {
			const dates: string[] = [];
			if (last) dates.push(last);
			const base = last ? Number(last.slice(0, 4)) : 2025;
			const extra = Math.floor(rand() * 3);
			for (let i = 1; i <= extra; i++) {
				const y = base - i;
				if (y < 2022) break;
				dates.push(
					`${y}-${String(1 + Math.floor(rand() * 12)).padStart(2, "0")}-${String(1 + Math.floor(rand() * 28)).padStart(2, "0")}`,
				);
			}
			for (const performedOn of dates) {
				const amount = PACKAGE_PRICE[tier ?? ""] ?? 3650;
				const reimbursementStatus = weighted(rand, REIMBURSEMENT_MIX);
				checkups.push({
					employeeId: r.employee_id,
					subject,
					year: Number(performedOn.slice(0, 4)),
					performedOn,
					provider: `${pick(rand, PROVIDERS)} - ${r.city}`,
					packageTier: tier ?? "Basic_Preventive",
					reportAvailable: true,
					reportConsentStatus: weighted(rand, CONSENT_MIX),
					reimbursementStatus,
					reimbursementAmount:
						reimbursementStatus === "NOT_APPLICABLE"
							? null
							: amount,
					reimbursementUpdatedOn:
						reimbursementStatus === "NOT_APPLICABLE"
							? null
							: performedOn,
				});
			}
		};
		history("EMPLOYEE", lastCheckupDate, NULL(r.package_tier));
		if (r.spouse_is_eligible === "True" && rand() < 0.6) {
			history(
				"SPOUSE",
				null,
				NULL(r.spouse_package_tier) ?? "Basic_Preventive",
			);
		}
	});

	// Remote-site camp plans for pending onsite staff (dummy sites).
	const campPlans: CampPlanSeed[] = [
		{
			siteName: "Dharwad Works (dummy site)",
			city: "Dharwad",
			pendingHeadcount: 9,
			proposedCenter: "Apollo Diagnostics - Hubballi (dummy)",
			proposedDate: "2026-12-12",
			odDays: 1,
			rationale:
				"No centre within 60 km. Camp with portable imaging plus one hub-visit day for imaging-only cases.",
		},
		{
			siteName: "Jamnagar Plant (dummy site)",
			city: "Jamnagar",
			pendingHeadcount: 6,
			proposedCenter: "Onsite camp",
			proposedDate: "2026-12-15",
			odDays: 1,
			rationale:
				"Nearest centre is 3 h away. Onsite camp for blood and ECG; mammogram not required for this cohort.",
		},
	];

	const bills: BillSeed[] = [
		{
			employeeId: null,
			provider: "MediBuddy",
			billDate: "2026-11-20",
			patientName: "Aarav Sharma",
			amount: 4200,
			confidence: 0.96,
			rawText:
				"MediBuddy Health Check Invoice. Patient: Aarav Sharma. Date 20-Nov-2026. Package: Comprehensive Executive. Total INR 4,200.",
		},
		{
			employeeId: null,
			provider: "Apollo 24|7",
			billDate: "2026-11-25",
			patientName: "Rohan Kulkarni",
			amount: 3650,
			confidence: 0.91,
			rawText:
				"APOLLO 24|7 Receipt  Pt: R. Kulkarni  Dt 25/11/2026  Basic Preventive  Amt Rs.3,650/-",
		},
		{
			employeeId: null,
			provider: "Unreadable",
			billDate: "2026-11-27",
			patientName: "",
			amount: 0,
			confidence: 0.42,
			rawText: "[scan artefact] ... 2 ... Dt ?? ... health ... INR ?,???",
		},
	];

	// Bill-to-employee matches (employees that already show a verified bill).
	for (const bill of bills) {
		const match = employees.find((e) => e.fullName === bill.patientName);
		bill.employeeId = match?.employeeId ?? null;
	}

	return {
		cycle: {
			label: "AHC cycle 2026-27 (demo)",
			windowStart: AHC_WINDOW_START,
			windowEnd: "2026-12-31",
			demoDate: DEMO_DATE,
		},
		employees,
		slots,
		appointments,
		checkups,
		campRequests,
		agentMessages,
		bills,
		campPlans,
		warnings,
	};
}
