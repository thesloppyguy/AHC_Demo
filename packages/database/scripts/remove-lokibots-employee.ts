/**
 * Remove all LokiBots IC demo employees (and cascaded related rows).
 *
 *   pnpm --filter @repo/database remove:lokibots
 */
import { db } from "../prisma/client";

const LOKIBOTS_IC = "lokibots";

async function main() {
	const existing = await db.ahcEmployee.findMany({
		where: { ic: LOKIBOTS_IC },
		select: {
			id: true,
			employeeId: true,
			username: true,
			email: true,
		},
	});

	if (existing.length === 0) {
		console.log(`No employees found with ic="${LOKIBOTS_IC}".`);
		return;
	}

	console.log(
		`Removing ${existing.length} employee(s):\n${JSON.stringify(existing, null, 2)}`,
	);

	const result = await db.ahcEmployee.deleteMany({
		where: { ic: LOKIBOTS_IC },
	});

	console.log(`Deleted ${result.count} LokiBots employee(s).`);
}

main()
	.catch((error) => {
		console.error(error);
		process.exit(1);
	})
	.finally(async () => {
		await db.$disconnect();
	});
