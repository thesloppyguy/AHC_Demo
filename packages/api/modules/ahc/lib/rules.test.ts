// Run from repo root:  node --test packages/api/modules/ahc/lib/
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
	addDays,
	DEMO_DATE,
	escalationOwner,
	evaluateEligibility,
	monthsBetween,
	triggeredEscalations,
} from "./rules.ts";

function loadEligibilityCsv() {
	const text = readFileSync(
		join(
			process.cwd(),
			"data",
			"employee_and_spouse_health_check_eligibility_100.csv",
		),
		"utf8",
	);
	const [header, ...lines] = text.trim().split("\n");
	const cols = header.split(",");
	return lines.map((line) => {
		const values = line.split(",");
		return Object.fromEntries(cols.map((c, i) => [c, values[i]]));
	});
}

test("eligibility reproduces the labelled demo dataset (100/100)", () => {
	const rows = loadEligibilityCsv();
	assert.equal(rows.length, 100);
	for (const r of rows) {
		const result = evaluateEligibility({
			age: Number(r.age),
			hireDate: r.hire_date,
			employmentStatus: r.employment_status,
			roleRiskCategory: r.role_risk_category,
			lastCheckupDate:
				r.last_checkup_date === "NULL" ? null : r.last_checkup_date,
		});
		assert.equal(
			result.isEligible,
			r.is_eligible === "True",
			`${r.employee_id} eligibility`,
		);
		assert.equal(
			result.rule,
			r.eligibility_rule_triggered,
			`${r.employee_id} rule`,
		);
	}
});

test("statutory 40+ flag only for eligible employees aged 40+", () => {
	const base = {
		hireDate: "2015-01-01",
		employmentStatus: "Active",
		roleRiskCategory: "Standard",
		lastCheckupDate: null,
	};
	assert.equal(
		evaluateEligibility({ ...base, age: 45 }).isStatutory40Plus,
		true,
	);
	assert.equal(
		evaluateEligibility({ ...base, age: 39 }).isStatutory40Plus,
		false,
	);
	const onNotice = evaluateEligibility({
		...base,
		age: 50,
		employmentStatus: "Notice_Period",
	});
	assert.equal(onNotice.isStatutory40Plus, false);
});

test("monthsBetween counts whole calendar months", () => {
	assert.equal(monthsBetween("2026-08-01", "2026-12-02"), 4);
	assert.equal(monthsBetween("2026-08-03", "2026-12-02"), 3);
	assert.equal(monthsBetween("2019-04-15", "2026-12-02"), 91);
});

test("escalation ladder fires at window+15/30/45/60", () => {
	const window = "2026-11-01";
	assert.equal(addDays(window, 15), "2026-11-16");
	assert.equal(addDays(window, 60), "2026-12-31");

	const notBooked = {
		isBooked: false,
		isCompleted: false,
		isStatutory40Plus: false,
	};
	assert.deepEqual(triggeredEscalations(notBooked, window, "2026-11-15"), []);
	assert.deepEqual(triggeredEscalations(notBooked, window, "2026-11-16"), [
		"T1",
	]);
	assert.deepEqual(triggeredEscalations(notBooked, window, DEMO_DATE), [
		"T1",
		"T2",
	]);
	assert.deepEqual(triggeredEscalations(notBooked, window, "2026-12-16"), [
		"T1",
		"T2",
		"T3",
	]);
});

test("T1 stops once booked; T4 only for statutory 40+", () => {
	const window = "2026-11-01";
	const booked = {
		isBooked: true,
		isCompleted: false,
		isStatutory40Plus: false,
	};
	assert.deepEqual(triggeredEscalations(booked, window, "2026-12-20"), [
		"T2",
		"T3",
	]);

	const statutory = {
		isBooked: false,
		isCompleted: false,
		isStatutory40Plus: true,
	};
	assert.deepEqual(triggeredEscalations(statutory, window, "2026-12-31"), [
		"T1",
		"T2",
		"T3",
		"T4",
	]);
	const nonStatutory = { ...statutory, isStatutory40Plus: false };
	assert.ok(
		!triggeredEscalations(nonStatutory, window, "2026-12-31").includes(
			"T4",
		),
	);
});

test("completed cases never escalate", () => {
	const done = { isBooked: true, isCompleted: true, isStatutory40Plus: true };
	assert.deepEqual(
		triggeredEscalations(done, "2026-11-01", "2027-01-01"),
		[],
	);
});

test("escalation owners match SOP section 6", () => {
	assert.equal(escalationOwner("T4"), "Head - HR SSC");
	assert.equal(escalationOwner("T2"), "Lead - AHC and HRBP");
});
