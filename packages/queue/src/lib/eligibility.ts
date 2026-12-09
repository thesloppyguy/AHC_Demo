/**
 * Outbound outreach eligibility for the Myzone employee-master schema.
 * Mirrors the demo rules engine with defaults for missing HR fields:
 * employment is treated as Active, risk category as Standard.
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

/** Digits-only length after stripping leading zeros / country code noise. */
export function hasDialablePhone(phoneNumber: string): boolean {
	const digits = phoneNumber.replace(/\D/g, "");
	return digits.length >= 8;
}

export function evaluateOutboundEligibility(
	input: OutboundEligibilityInput,
	asOf: Date = new Date(),
): OutboundEligibilityResult {
	if (!hasDialablePhone(input.phoneNumber)) {
		return {
			eligible: false,
			reason: "Missing or invalid phone number",
			age: ageOn(input.dateOfBirth, asOf),
			isStatutory40Plus: false,
		};
	}

	const asOfIso = iso(asOf);
	const age = ageOn(input.dateOfBirth, asOf);
	const tenureMonths = monthsBetween(iso(input.dateOfHiring), asOfIso);
	const lastCheckup = input.lastCheckupDate
		? iso(input.lastCheckupDate)
		: null;
	const coolingDown =
		lastCheckup !== null && monthsBetween(lastCheckup, asOfIso) < 12;
	const isStatutory40Plus = age >= 40;

	if (isStatutory40Plus && !coolingDown) {
		return {
			eligible: true,
			reason: "Rule_A_Age_40_Plus",
			age,
			isStatutory40Plus: true,
		};
	}

	if (tenureMonths < 12) {
		return {
			eligible: false,
			reason: "Rule_D_Probation_Under_12M",
			age,
			isStatutory40Plus: false,
		};
	}

	if (coolingDown) {
		return {
			eligible: false,
			reason: "Rule_D_Cooldown_Period_Active",
			age,
			isStatutory40Plus: false,
		};
	}

	return {
		eligible: true,
		reason: "Rule_C_Tenure_12M_Plus",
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
