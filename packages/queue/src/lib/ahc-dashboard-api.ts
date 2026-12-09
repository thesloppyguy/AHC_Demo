export interface AhcDashboardRow {
	psno?: string;
	staffName?: string;
	ahcDoneOn?: string | null;
	ahcDoneFor?: string | null;
	hospitalName?: string | null;
	city?: string | null;
	source?: string | null;
	comments?: string | null;
	icCode?: string | null;
	jobCode?: string | null;
}

export interface AhcAppointmentRecord {
	psno: string;
	staffName: string;
	ahcDoneOn: Date;
	ahcDoneFor: string;
	hospitalName: string;
	city: string;
	source: string;
	comments: string | null;
	icCode: string;
	jobCode: string;
}

const MONTHS: Record<string, number> = {
	Jan: 0,
	Feb: 1,
	Mar: 2,
	Apr: 3,
	May: 4,
	Jun: 5,
	Jul: 6,
	Aug: 7,
	Sep: 8,
	Oct: 9,
	Nov: 10,
	Dec: 11,
};

function requireEnv(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) {
		throw new Error(`Missing required env var ${name}`);
	}
	return value;
}

/** MyTime sometimes embeds raw control chars inside string fields. */
function parseDashboardJson(text: string): unknown {
	try {
		return JSON.parse(text) as unknown;
	} catch {
		const sanitized = text.replace(/[\u0000-\u001F]/g, " ");
		return JSON.parse(sanitized) as unknown;
	}
}

/** Parse dashboard dates like `30-May-2026`. */
export function parseAhcDashboardDate(value: string | null | undefined): Date | null {
	if (!value?.trim()) return null;
	const match = value
		.trim()
		.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
	if (!match) return null;
	const day = Number(match[1]);
	const mon = match[2] ?? "";
	const monthKey = `${mon.charAt(0).toUpperCase()}${mon.slice(1).toLowerCase()}`;
	const month = MONTHS[monthKey];
	const year = Number(match[3]);
	if (month === undefined || !day || !year) return null;
	const date = new Date(Date.UTC(year, month, day));
	return Number.isNaN(date.getTime()) ? null : date;
}

export function mapDashboardRow(row: AhcDashboardRow): AhcAppointmentRecord | null {
	const psno = row.psno?.trim();
	const ahcDoneOn = parseAhcDashboardDate(row.ahcDoneOn);
	if (!psno || !ahcDoneOn) return null;

	return {
		psno,
		staffName: row.staffName?.trim() || psno,
		ahcDoneOn,
		ahcDoneFor: row.ahcDoneFor?.trim() || "Self",
		hospitalName: row.hospitalName?.trim() || "",
		city: row.city?.trim() || "",
		source: row.source?.trim() || "Dashboard",
		comments: row.comments?.trim() ? row.comments.trim() : null,
		icCode: row.icCode?.trim() || "",
		jobCode: row.jobCode?.trim() || "",
	};
}

/** Fetch AHC master history from Azure APIM (retries handled by caller). */
export async function fetchAhcDashboardHistory(): Promise<{
	rawCount: number;
	appointments: AhcAppointmentRecord[];
	skipped: number;
}> {
	const url = requireEnv("AHC_DASHBOARD_API_URL");
	const apiKey = requireEnv("AHC_DASHBOARD_API_KEY");
	const userID = Number(requireEnv("AHC_DASHBOARD_USER_ID"));
	const companyCode = Number(requireEnv("AHC_DASHBOARD_COMPANY_CODE"));
	const tranType =
		process.env.AHC_DASHBOARD_TRAN_TYPE?.trim() || "Master";

	const response = await fetch(url, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			"Ocp-Apim-Subscription-Key": apiKey,
		},
		body: JSON.stringify({ userID, tranType, companyCode }),
	});

	const text = await response.text();
	if (!response.ok) {
		throw new Error(
			`AHC dashboard HTTP ${response.status}: ${text.slice(0, 300)}`,
		);
	}

	let payload: unknown;
	try {
		payload = parseDashboardJson(text);
	} catch {
		throw new Error(`AHC dashboard returned non-JSON: ${text.slice(0, 200)}`);
	}

	if (payload && typeof payload === "object" && !Array.isArray(payload)) {
		const err = payload as { errorMessage?: string; tranType?: string };
		if (err.errorMessage) {
			throw new Error(`AHC dashboard upstream error: ${err.errorMessage}`);
		}
		throw new Error(
			`AHC dashboard unexpected object response: ${JSON.stringify(payload).slice(0, 200)}`,
		);
	}

	if (!Array.isArray(payload)) {
		throw new Error("AHC dashboard response is not an array");
	}

	const appointments: AhcAppointmentRecord[] = [];
	let skipped = 0;
	for (const row of payload as AhcDashboardRow[]) {
		const mapped = mapDashboardRow(row);
		if (!mapped) {
			skipped += 1;
			continue;
		}
		appointments.push(mapped);
	}

	return { rawCount: payload.length, appointments, skipped };
}
