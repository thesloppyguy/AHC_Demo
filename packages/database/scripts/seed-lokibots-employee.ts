/**
 * Seed LokiBots IC demo employees for outbound / agent testing.
 *
 *   pnpm --filter @repo/database seed:lokibots
 */
import { db } from "../prisma/client";

const LOKIBOTS_IC = "lokibots";

const employees = [
	{
		employeeId: "lokibots-sahil",
		username: "Sahil",
		gender: "M",
		dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
		email: "sahil@lokibots.com",
		phoneNumber: "9958684675",
		dateOfHiring: new Date("2020-01-01T00:00:00.000Z"),
		ic: LOKIBOTS_IC,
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
	},
	{
		employeeId: "lokibots-lokesh",
		username: "Lokesh",
		gender: "M",
		dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
		email: "lokesh@lokibots.com",
		phoneNumber: "+14087078834",
		dateOfHiring: new Date("2020-01-01T00:00:00.000Z"),
		ic: LOKIBOTS_IC,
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
	},
	{
		employeeId: "lokibots-savitha",
		username: "Savitha",
		gender: "F",
		dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
		email: "Savitha@lokibots.com",
		phoneNumber: "9902511228",
		dateOfHiring: new Date("2020-01-01T00:00:00.000Z"),
		ic: LOKIBOTS_IC,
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
	},
];

async function main() {
	for (const employee of employees) {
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

	console.log(`Seeded ${employees.length} LokiBots employees.`);
}

main()
	.catch((error) => {
		console.error(error);
		process.exit(1);
	})
	.finally(async () => {
		await db.$disconnect();
	});
