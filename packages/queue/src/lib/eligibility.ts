/**
 * Outbound outreach eligibility for the Myzone employee-master schema.
 *
 * Rules:
 * - joining < 11 months → not eligible
 * - joining >= 11 months and never had AHC → eligible
 * - age >= 35 → every 1 year; else every 2 years
 * - eligible when last checkup is beyond that gap
 */

export type OutboundEligibilityInput = {
	dateOfBirth: Date;
	dateOfHiring: Date;
	lastCheckupDate: Date | null;
	phoneNumber: string;
};

export type OutboundEligibilityResult = {
	eligible: boolean;
	reason: string;
	age: number;
	isStatutory40Plus: boolean;
};

const ANNUAL_ELIGIBILITY_AGE = 35;
const MIN_TENURE_MONTHS = 11;
const STATUTORY_AGE = 40;

const iso = (d: Date) => d.toISOString().slice(0, 10);

function monthsBetween(from: string, to: string): number {
	const [fy, fm, fd] = from.split("-").map(Number);
	const [ty, tm, td] = to.split("-").map(Number);
	let months = (ty - fy) * 12 + (tm - fm);
	if ((td ?? 0) < (fd ?? 0)) months -= 1;
	return months;
}

function ageOn(dob: Date, asOf: Date): number {
	let age = asOf.getUTCFullYear() - dob.getUTCFullYear();
	const m = asOf.getUTCMonth() - dob.getUTCMonth();
	if (m < 0 || (m === 0 && asOf.getUTCDate() < dob.getUTCDate())) {
		age -= 1;
	}
	return age;
}

function checkupGapMonths(age: number): number {
	return age >= ANNUAL_ELIGIBILITY_AGE ? 12 : 24;
}

/** Digits-only length after stripping leading zeros / country code noise. */
export function hasDialablePhone(phoneNumber: string): boolean {
	const digits = phoneNumber.replace(/\D/g, "");
	return digits.length >= 8;
}

export function evaluateOutboundEligibility(
	input: OutboundEligibilityInput,
	asOf: Date = new Date(),
): OutboundEligibilityResult {
	const age = ageOn(input.dateOfBirth, asOf);

	if (!hasDialablePhone(input.phoneNumber)) {
		return {
			eligible: false,
			reason: "Missing or invalid phone number",
			age,
			isStatutory40Plus: false,
		};
	}

	const asOfIso = iso(asOf);
	const tenureMonths = monthsBetween(iso(input.dateOfHiring), asOfIso);
	const lastCheckup = input.lastCheckupDate
		? iso(input.lastCheckupDate)
		: null;
	const gapMonths = checkupGapMonths(age);
	const isStatutory40Plus = age >= STATUTORY_AGE;

	if (tenureMonths < MIN_TENURE_MONTHS) {
		return {
			eligible: false,
			reason: "Rule_Tenure_Under_11M",
			age,
			isStatutory40Plus: false,
		};
	}

	if (lastCheckup === null) {
		return {
			eligible: true,
			reason: "Rule_Never_Had_Ahc",
			age,
			isStatutory40Plus,
		};
	}

	const monthsSinceCheckup = monthsBetween(lastCheckup, asOfIso);
	if (monthsSinceCheckup >= gapMonths) {
		return {
			eligible: true,
			reason:
				gapMonths === 12
					? "Rule_Gap_Exceeded_Annual"
					: "Rule_Gap_Exceeded_Biennial",
			age,
			isStatutory40Plus,
		};
	}

	return {
		eligible: false,
		reason: "Rule_Cooldown_Active",
		age,
		isStatutory40Plus: false,
	};
}

/** Normalize local Indian-style numbers to E.164 when possible. */
export function normalizePhoneNumber(
	phoneNumber: string,
	defaultCountryCode = "+91",
): string | null {
	const trimmed = phoneNumber.trim();
	if (!trimmed) return null;

	if (trimmed.startsWith("+")) {
		const digits = trimmed.slice(1).replace(/\D/g, "");
		return digits.length >= 8 ? `+${digits}` : null;
	}

	let digits = trimmed.replace(/\D/g, "");
	if (digits.length === 0) return null;

	// Drop a single leading 0 (local trunk prefix).
	if (digits.startsWith("0") && digits.length >= 10) {
		digits = digits.slice(1);
	}

	const cc = defaultCountryCode.replace(/\D/g, "");
	if (digits.startsWith(cc) && digits.length > 10) {
		return `+${digits}`;
	}

	if (digits.length >= 8 && digits.length <= 12) {
		return `+${cc}${digits}`;
	}

	return digits.length >= 8 ? `+${digits}` : null;
}
