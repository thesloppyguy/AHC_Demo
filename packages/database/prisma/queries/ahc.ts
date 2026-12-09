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

export async function listAhcEmployees({
	search,
	ic,
	page = 1,
	pageSize = 20,
}: {
	search?: string;
	ic?: string;
	page?: number;
	pageSize?: number;
} = {}) {
	const q = search?.trim();
	const where = {
		...(ic ? { ic } : {}),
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
