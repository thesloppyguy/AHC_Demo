import type { Prisma } from "../generated/client";
import { db } from "../client";

const employeeSelect = {
	id: true,
	employeeId: true,
	username: true,
	gender: true,
	dateOfBirth: true,
	email: true,
	phoneNumber: true,
	dateOfHiring: true,
	ic: true,
	icDescription: true,
	sbg: true,
	sbgDescription: true,
	businessUnit: true,
	businessUnitDescription: true,
	baseLocation: true,
	baseLocationDescription: true,
	payGrade: true,
	grade: true,
	hrmanagerId: true,
	hrmanagerName: true,
	createdAt: true,
	updatedAt: true,
} as const;

const appointmentSelect = {
	id: true,
	psno: true,
	staffName: true,
	ahcDoneOn: true,
	ahcDoneFor: true,
	hospitalName: true,
	city: true,
	source: true,
	comments: true,
	icCode: true,
	jobCode: true,
} as const;

const ACTIVE_OUTBOUND_STATUSES = ["PENDING", "PAUSED", "DIALING"] as const;

/** Directory AHC status aligned with L&T eligibility rules. */
export type AhcListStatus =
	| "PENDING"
	| "SCHEDULED"
	| "COMPLETED"
	| "NOT_ELIGIBLE";

const ANNUAL_ELIGIBILITY_AGE = 35;
const MIN_TENURE_MONTHS = 11;

function monthsAgoDate(months: number, asOf = new Date()) {
	const d = new Date(
		Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()),
	);
	d.setUTCMonth(d.getUTCMonth() - months);
	return d;
}

/** DOB on or before this date ⇒ age >= `age` on `asOf`. */
function dobCutoffForAge(age: number, asOf = new Date()) {
	return new Date(
		Date.UTC(
			asOf.getUTCFullYear() - age,
			asOf.getUTCMonth(),
			asOf.getUTCDate(),
		),
	);
}

function eligibleWhere(asOf = new Date()): Prisma.AhcEmployeeWhereInput {
	const hireCutoff = monthsAgoDate(MIN_TENURE_MONTHS, asOf);
	const age35Dob = dobCutoffForAge(ANNUAL_ELIGIBILITY_AGE, asOf);
	const oneYearAgo = monthsAgoDate(12, asOf);
	const twoYearsAgo = monthsAgoDate(24, asOf);

	return {
		dateOfHiring: { lte: hireCutoff },
		OR: [
			{
				dateOfBirth: { lte: age35Dob },
				appointments: { none: { ahcDoneOn: { gte: oneYearAgo } } },
			},
			{
				dateOfBirth: { gt: age35Dob },
				appointments: { none: { ahcDoneOn: { gte: twoYearsAgo } } },
			},
		],
	};
}

function completedWhere(asOf = new Date()): Prisma.AhcEmployeeWhereInput {
	const hireCutoff = monthsAgoDate(MIN_TENURE_MONTHS, asOf);
	const age35Dob = dobCutoffForAge(ANNUAL_ELIGIBILITY_AGE, asOf);
	const oneYearAgo = monthsAgoDate(12, asOf);
	const twoYearsAgo = monthsAgoDate(24, asOf);

	return {
		dateOfHiring: { lte: hireCutoff },
		OR: [
			{
				dateOfBirth: { lte: age35Dob },
				appointments: { some: { ahcDoneOn: { gte: oneYearAgo } } },
			},
			{
				dateOfBirth: { gt: age35Dob },
				appointments: { some: { ahcDoneOn: { gte: twoYearsAgo } } },
			},
		],
	};
}

function ahcStatusWhere(
	status: AhcListStatus,
	asOf = new Date(),
): Prisma.AhcEmployeeWhereInput {
	const activeOutbound = {
		outboundQueue: {
			some: { status: { in: [...ACTIVE_OUTBOUND_STATUSES] } },
		},
	};
	const noActiveOutbound = {
		outboundQueue: {
			none: { status: { in: [...ACTIVE_OUTBOUND_STATUSES] } },
		},
	};

	if (status === "NOT_ELIGIBLE") {
		return {
			dateOfHiring: { gt: monthsAgoDate(MIN_TENURE_MONTHS, asOf) },
		};
	}
	if (status === "COMPLETED") return completedWhere(asOf);
	if (status === "SCHEDULED") {
		return { AND: [eligibleWhere(asOf), activeOutbound] };
	}
	return { AND: [eligibleWhere(asOf), noActiveOutbound] };
}

export async function listAhcEmployees({
	search,
	ic,
	businessUnit,
	ahcStatus,
	page = 1,
	pageSize = 20,
}: {
	search?: string;
	ic?: string;
	businessUnit?: string;
	ahcStatus?: AhcListStatus;
	page?: number;
	pageSize?: number;
} = {}) {
	const q = search?.trim();
	const where: Prisma.AhcEmployeeWhereInput = {
		...(ic ? { ic } : {}),
		...(businessUnit ? { businessUnit } : {}),
		...(ahcStatus ? ahcStatusWhere(ahcStatus) : {}),
		...(q
			? {
					OR: [
						{ username: { contains: q, mode: "insensitive" as const } },
						{ employeeId: { contains: q, mode: "insensitive" as const } },
						{ email: { contains: q, mode: "insensitive" as const } },
						{ ic: { contains: q, mode: "insensitive" as const } },
						{
							icDescription: {
								contains: q,
								mode: "insensitive" as const,
							},
						},
						{
							baseLocationDescription: {
								contains: q,
								mode: "insensitive" as const,
							},
						},
						{
							businessUnitDescription: {
								contains: q,
								mode: "insensitive" as const,
							},
						},
					],
				}
			: {}),
	};

	const [total, rows] = await Promise.all([
		db.ahcEmployee.count({ where }),
		db.ahcEmployee.findMany({
			where,
			orderBy: [{ ic: "asc" }, { username: "asc" }],
			skip: (page - 1) * pageSize,
			take: pageSize,
			select: {
				...employeeSelect,
				appointments: {
					orderBy: { ahcDoneOn: "desc" },
					take: 1,
					select: appointmentSelect,
				},
				outboundQueue: {
					where: { status: { in: [...ACTIVE_OUTBOUND_STATUSES] } },
					take: 1,
					select: { id: true, status: true },
				},
			},
		}),
	]);

	return { total, rows };
}

export async function getAhcEmployeeDetail(employeeId: string) {
	return await db.ahcEmployee.findUnique({
		where: { employeeId },
		select: {
			...employeeSelect,
			appointments: {
				orderBy: { ahcDoneOn: "desc" },
				select: appointmentSelect,
			},
		},
	});
}

export async function getAhcEmployeeDetailByEmail(email: string) {
	return await db.ahcEmployee.findFirst({
		where: { email: { equals: email, mode: "insensitive" } },
		select: {
			...employeeSelect,
			appointments: {
				orderBy: { ahcDoneOn: "desc" },
				select: appointmentSelect,
			},
		},
	});
}

/** Headcount + appointment coverage rollups for the overview dashboard. */
export async function getAhcEmployeeRollups() {
	const employees = await db.ahcEmployee.findMany({
		select: {
			employeeId: true,
			ic: true,
			icDescription: true,
			businessUnit: true,
			businessUnitDescription: true,
			baseLocation: true,
			baseLocationDescription: true,
			appointments: {
				select: { ahcDoneOn: true },
				orderBy: { ahcDoneOn: "desc" },
				take: 1,
			},
		},
	});

	return employees;
}

export async function getAhcDistinctIcs() {
	const rows = await db.ahcEmployee.findMany({
		distinct: ["ic"],
		select: { ic: true, icDescription: true },
		orderBy: { ic: "asc" },
	});
	return rows;
}

export async function getAhcDistinctBusinessUnits() {
	const rows = await db.ahcEmployee.findMany({
		distinct: ["businessUnit"],
		select: { businessUnit: true, businessUnitDescription: true },
		orderBy: { businessUnit: "asc" },
	});
	return rows;
}

/** Candidates for outbound AHC outreach (filter eligibility in the queue job). */
export async function listAhcOutboundCandidates({
	ics,
	limit,
}: {
	ics?: string[];
	limit?: number;
} = {}) {
	return await db.ahcEmployee.findMany({
		where: {
			...(ics && ics.length > 0 ? { ic: { in: ics } } : {}),
			phoneNumber: { not: "" },
		},
		orderBy: [{ ic: "asc" }, { employeeId: "asc" }],
		...(limit ? { take: limit } : {}),
		select: {
			id: true,
			employeeId: true,
			username: true,
			email: true,
			phoneNumber: true,
			gender: true,
			dateOfBirth: true,
			dateOfHiring: true,
			ic: true,
			icDescription: true,
			baseLocation: true,
			baseLocationDescription: true,
			appointments: {
				orderBy: { ahcDoneOn: "desc" },
				take: 1,
				select: { ahcDoneOn: true },
			},
		},
	});
}
