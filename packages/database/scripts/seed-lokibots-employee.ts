/**
 * One-off seed: LokiBots IC demo employee for outbound / agent testing.
 *
 *   pnpm --filter @repo/database exec dotenv -e ../../.env.local -- tsx scripts/seed-lokibots-employee.ts
 */
import { db } from "../prisma/client";

async function main() {
	const employee = {
		employeeId: "lokibots",
		username: "lokesh",
		gender: "M",
		dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
		email: "sahil@lokibots.com",
		phoneNumber: "9958684675",
		dateOfHiring: new Date("2020-01-01T00:00:00.000Z"),
		ic: "lokibots",
		icDescription: "LokiBots",
		sbg: "LOKIBOTS",
		sbgDescription: "LokiBots",
		businessUnit: "LOKIBOTS",
		businessUnitDescription: "LokiBots",
		baseLocation: "BLR",
		baseLocationDescription: "Bengaluru",
		payGrade: "M1",
		grade: "M1",
		hrmanagerId: "lokibots-hr",
		hrmanagerName: "LokiBots HR",
	};

	const { employeeId, ...data } = employee;
	const row = await db.ahcEmployee.upsert({
		where: { employeeId },
		create: { employeeId, ...data },
		update: data,
	});

	console.log(
		JSON.stringify(
			{
				id: row.id,
				employeeId: row.employeeId,
				username: row.username,
				ic: row.ic,
				email: row.email,
				phoneNumber: row.phoneNumber,
			},
			null,
			2,
		),
	);
}

main()
	.catch((error) => {
		console.error(error);
		process.exit(1);
	})
	.finally(async () => {
		await db.$disconnect();
	});
