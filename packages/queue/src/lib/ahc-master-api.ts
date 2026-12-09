import { request as httpsRequest } from "node:https";
import { URL } from "node:url";

export interface MyzoneEmployeeRaw {
	EMPLOYEEID?: string;
	USERNAME?: string;
	GENDER?: string;
	DATEOFBIRTH?: string;
	EMAILADDRESS?: string;
	PHONENUMBER?: string;
	DATEOFHIRING?: string;
	EMPLOYMENTSTATUS?: string;
	DATEOFJOINING?: string;
	IC?: string;
	ICDESCRIPTION?: string;
	SBG?: string;
	SBGDESCRIPTION?: string;
	BUSINESSUNIT?: string;
	BUSINESSUNITDESCRIPTION?: string;
	BASELOCATION?: string;
	BASELOCATIONDESCRIPTION?: string;
	PAYGRADE?: string;
	GRADE?: string;
	HRMANAGERID?: string;
	HRMANAGERNAME?: string;
}

export interface AhcEmployeeRecord {
	employeeId: string;
	username: string;
	gender: string;
	dateOfBirth: Date;
	email: string | null;
	phoneNumber: string;
	dateOfHiring: Date;
	ic: string;
	icDescription: string;
	sbg: string;
	sbgDescription: string;
	businessUnit: string;
	businessUnitDescription: string;
	baseLocation: string;
	baseLocationDescription: string;
	payGrade: string;
	grade: string;
	hrmanagerId: string;
	hrmanagerName: string | null;
}

interface MyzonePayload {
	MyzoneData?: {
		Employee?: MyzoneEmployeeRaw | MyzoneEmployeeRaw[];
	};
}

function requireEnv(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) {
		throw new Error(`Missing required env var ${name}`);
	}
	return value;
}

function asEmployeeArray(
	employee: MyzoneEmployeeRaw | MyzoneEmployeeRaw[] | undefined,
): MyzoneEmployeeRaw[] {
	if (!employee) {
		return [];
	}
	return Array.isArray(employee) ? employee : [employee];
}

function parseDate(value: string | undefined): Date | null {
	if (!value?.trim()) {
		return null;
	}
	const date = new Date(`${value.trim()}T00:00:00.000Z`);
	if (Number.isNaN(date.getTime())) {
		return null;
	}
	return date;
}

function cleanOptional(value: string | undefined): string | null {
	const trimmed = value?.trim();
	return trimmed ? trimmed : null;
}

function cleanRequired(value: string | undefined, fallback = ""): string {
	return value?.trim() || fallback;
}

/** Map a raw Myzone employee row into an AhcEmployee upsert payload. */
export function mapMyzoneEmployee(
	raw: MyzoneEmployeeRaw,
): AhcEmployeeRecord | null {
	const employeeId = cleanOptional(raw.EMPLOYEEID);
	const username = cleanOptional(raw.USERNAME);
	const dateOfBirth = parseDate(raw.DATEOFBIRTH);
	const dateOfHiring =
		parseDate(raw.DATEOFHIRING) ?? parseDate(raw.DATEOFJOINING);
	const ic = cleanOptional(raw.IC);
	const hrmanagerId = cleanOptional(raw.HRMANAGERID);

	if (
		!employeeId ||
		!username ||
		!dateOfBirth ||
		!dateOfHiring ||
		!ic ||
		!hrmanagerId
	) {
		return null;
	}

	return {
		employeeId,
		username,
		gender: cleanRequired(raw.GENDER, "U"),
		dateOfBirth,
		email: cleanOptional(raw.EMAILADDRESS),
		phoneNumber: cleanRequired(raw.PHONENUMBER),
		dateOfHiring,
		ic,
		icDescription: cleanRequired(raw.ICDESCRIPTION),
		sbg: cleanRequired(raw.SBG),
		sbgDescription: cleanRequired(raw.SBGDESCRIPTION),
		businessUnit: cleanRequired(raw.BUSINESSUNIT),
		businessUnitDescription: cleanRequired(raw.BUSINESSUNITDESCRIPTION),
		baseLocation: cleanRequired(raw.BASELOCATION),
		baseLocationDescription: cleanRequired(raw.BASELOCATIONDESCRIPTION),
		payGrade: cleanRequired(raw.PAYGRADE),
		grade: cleanRequired(raw.GRADE),
		hrmanagerId,
		hrmanagerName: cleanOptional(raw.HRMANAGERNAME),
	};
}

/** CPI AHCAPI expects GET with an XML body (same as the working curl). */
function getWithXmlBody(
	url: string,
	auth: string,
	body: string,
): Promise<{ statusCode: number; text: string }> {
	const parsed = new URL(url);
	const payload = Buffer.from(body, "utf8");

	return new Promise((resolve, reject) => {
		const req = httpsRequest(
			{
				protocol: parsed.protocol,
				hostname: parsed.hostname,
				port: parsed.port || 443,
				path: `${parsed.pathname}${parsed.search}`,
				method: "GET",
				headers: {
					"Content-Type": "application/xml",
					Authorization: auth,
					"Content-Length": payload.byteLength,
				},
			},
			(res) => {
				const chunks: Buffer[] = [];
				res.on("data", (chunk) => chunks.push(chunk));
				res.on("end", () => {
					resolve({
						statusCode: res.statusCode ?? 0,
						text: Buffer.concat(chunks).toString("utf8"),
					});
				});
			},
		);
		req.on("error", reject);
		req.write(payload);
		req.end();
	});
}

/** Fetch active employees for one IC from SAP CPI AHCAPI. */
export async function fetchEmployeesForIc(ic: string): Promise<{
	rawCount: number;
	employees: AhcEmployeeRecord[];
	skipped: number;
}> {
	const url = requireEnv("AHC_MASTER_API_URL");
	const auth = requireEnv("AHC_MASTER_API_AUTH");

	const { statusCode, text } = await getWithXmlBody(
		url,
		auth,
		`<Trigger><IC>${ic}</IC></Trigger>`,
	);

	if (statusCode < 200 || statusCode >= 300) {
		throw new Error(
			`AHCAPI ${ic} failed: HTTP ${statusCode}${text ? ` — ${text.slice(0, 200)}` : ""}`,
		);
	}

	const payload = JSON.parse(text) as MyzonePayload;
	const rawEmployees = asEmployeeArray(payload.MyzoneData?.Employee).filter(
		(row) => cleanRequired(row.EMPLOYMENTSTATUS, "A") === "A",
	);

	const employees: AhcEmployeeRecord[] = [];
	let skipped = 0;
	for (const raw of rawEmployees) {
		const mapped = mapMyzoneEmployee(raw);
		if (!mapped) {
			skipped += 1;
			continue;
		}
		employees.push(mapped);
	}

	return { rawCount: rawEmployees.length, employees, skipped };
}
