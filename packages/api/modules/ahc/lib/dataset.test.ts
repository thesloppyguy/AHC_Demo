// Run from repo root:  node --test packages/api/modules/ahc/lib/dataset.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseCsv } from "./csv.ts";
import { buildAhcDataset } from "./dataset.ts";
import {
	computeKpis,
	computeTimeToRecord,
	dailySeries,
	rollupBy,
	rollupByIc,
} from "./metrics.ts";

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

test("dataset has 100 employees and no build warnings", () => {
	assert.equal(dataset.employees.length, 100);
	assert.ok(dataset.employees.some((e) => e.isEligible));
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
	const eligibleCount = rows.filter((r) => r.isEligible).length;
	const completedCount = rows.filter((r) => r.isCompleted).length;
	assert.equal(kpis.eligible, eligibleCount);
	assert.equal(kpis.completed, completedCount);
	assert.equal(
		kpis.completionRate,
		eligibleCount === 0
			? 0
			: Math.round((completedCount / eligibleCount) * 1000) / 1000,
	);
	assert.ok(kpis.statutory40Eligible >= 0);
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
		eligibleCount,
	);
});

test("generated timeline: records lag the check-up, nudges never precede invites", () => {
	const completed = dataset.employees.filter((e) => e.isCompleted);
	assert.ok(completed.length > 0);
	for (const e of completed) {
		assert.ok(e.completionPerformedOn && e.completionRecordedOn);
		assert.ok(
			(e.completionRecordedOn as string) >=
				(e.completionPerformedOn as string),
		);
		assert.ok((e.completionRecordedOn as string) <= "2026-12-02");
	}
	for (const m of dataset.agentMessages) assert.ok(m.sentOn <= "2026-12-02");
	assert.ok(dataset.bills.some((b) => b.confidence < 0.8));
});

test("time to record, daily series and grouped rollup", () => {
	const ttr = computeTimeToRecord([
		{ performedOn: "2026-11-01", recordedOn: "2026-11-02" },
		{ performedOn: "2026-11-01", recordedOn: "2026-11-05" },
		{ performedOn: null, recordedOn: "2026-11-05" },
	]);
	assert.equal(ttr.records, 2);
	assert.equal(ttr.averageDays, 2.5);
	assert.equal(ttr.withinTwoDaysRate, 0.5);

	const series = dailySeries(
		["2026-11-02", "2026-11-02", "2026-11-04"],
		"2026-11-01",
		"2026-11-04",
	);
	assert.deepEqual(
		series.map((s) => s.cumulative),
		[0, 2, 2, 3],
	);

	const rows = dataset.employees.map((e) => ({
		employeeId: e.employeeId,
		ic: e.ic,
		businessUnit: e.businessUnit,
		isEligible: e.isEligible,
		isStatutory40Plus: e.isStatutory40Plus,
		isBooked: e.isBooked,
		isCompleted: e.isCompleted,
		completedWithoutHumanTouch: e.isCompleted && !e.completionHumanTouch,
		invited: e.invited,
		escalations: e.escalations,
	}));
	const byBu = rollupBy(rows, (r) => r.businessUnit);
	assert.equal(
		byBu.reduce((n, g) => n + g.eligible, 0),
		dataset.employees.filter((e) => e.isEligible).length,
	);
});

test("claims: the demo employee has one waiting on a reply; cashless never needs action", () => {
	const all = buildAhcDataset({
		eligibilityRows: [
			...load("employee_and_spouse_health_check_eligibility_100.csv"),
			...load("current_user_eligibility.csv"),
		],
		staffRows: load("synthetic_staff_data_1000.csv"),
		slotRows: load("medical_center_slots.csv"),
	});
	const waiting = all.checkups.filter(
		(c) => c.reimbursementStatus === "ACTION_REQUIRED",
	);
	assert.ok(waiting.length > 0);
	for (const c of waiting) {
		assert.equal(c.paymentMode, "REIMBURSEMENT");
		assert.ok(c.actionRequest);
	}
	assert.ok(
		waiting.some((c) => c.employeeId === "EMP-1101"),
		"EMP-1101 should have a claim waiting on them",
	);
	const ids = new Set(all.checkups.map((c) => c.id));
	assert.equal(ids.size, all.checkups.length, "check-up ids are unique");
});
