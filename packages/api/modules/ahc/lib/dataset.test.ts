// Run from repo root:  node --test packages/api/modules/ahc/lib/dataset.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseCsv } from "./csv.ts";
import { buildAhcDataset } from "./dataset.ts";
import { computeKpis, rollupByIc } from "./metrics.ts";

const load = (name: string) =>
	parseCsv(readFileSync(join(process.cwd(), "data", name), "utf8"));

const dataset = buildAhcDataset({
	eligibilityRows: load(
		"employee_and_spouse_health_check_eligibility_100.csv",
	),
	staffRows: load("synthetic_staff_data_1000.csv"),
	slotRows: load("medical_center_slots.csv"),
});

test("csv parser handles quotes and CRLF", () => {
	const rows = parseCsv('a,b\r\n"x, y","say ""hi"""\r\n');
	assert.deepEqual(rows, [{ a: "x, y", b: 'say "hi"' }]);
});

test("dataset has 100 employees, 81 eligible, no build warnings", () => {
	assert.equal(dataset.employees.length, 100);
	assert.equal(dataset.employees.filter((e) => e.isEligible).length, 81);
	assert.deepEqual(dataset.warnings, []);
});

test("slots are de-duplicated and every appointment slot resolves or is null", () => {
	assert.equal(dataset.slots.length, 3483);
	const keys = new Set(
		dataset.slots.map((s) => `${s.centerId}|${s.slotDate}|${s.slotStart}`),
	);
	for (const a of dataset.appointments) {
		if (a.slotKey) assert.ok(keys.has(a.slotKey), a.slotKey);
	}
});

test("only eligible employees are invited, booked or completed", () => {
	for (const e of dataset.employees) {
		if (!e.isEligible) {
			assert.equal(e.invited, false);
			assert.equal(e.isBooked, false);
			assert.equal(e.isCompleted, false);
		}
	}
});

test("KPIs from the seeded dataset", () => {
	const rows = dataset.employees.map((e) => ({
		employeeId: e.employeeId,
		ic: e.ic,
		isEligible: e.isEligible,
		isStatutory40Plus: e.isStatutory40Plus,
		isBooked: e.isBooked,
		isCompleted: e.isCompleted,
		completedWithoutHumanTouch: e.isCompleted && !e.completionHumanTouch,
		invited: e.invited,
		escalations: e.escalations,
	}));
	const kpis = computeKpis(rows);
	assert.equal(kpis.eligible, 81);
	assert.equal(kpis.completed, 13);
	assert.equal(kpis.completionRate, Math.round((13 / 81) * 1000) / 1000);
	assert.ok(kpis.statutory40Eligible > 0);
	assert.ok(kpis.statutory40Coverage >= 0 && kpis.statutory40Coverage <= 1);
	// T1 must not fire for booked cases.
	const t1Booked = rows.filter(
		(r) => r.isBooked && r.escalations.includes("T1"),
	);
	assert.equal(t1Booked.length, 0);
	// IC rollup covers all eligible employees.
	const rollup = rollupByIc(rows);
	assert.equal(
		rollup.reduce((s, r) => s + r.eligible, 0),
		81,
	);
});
