// Run from repo root:  node --test packages/api/modules/ahc/lib/
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	addDays,
	ANNUAL_ELIGIBILITY_AGE,
	checkupGapMonths,
	DEMO_DATE,
	escalationOwner,
	evaluateEligibility,
	MIN_TENURE_MONTHS,
	monthsBetween,
	triggeredEscalations,
} from "./rules.ts";

test("tenure under 11 months is not eligible", () => {
	const result = evaluateEligibility(
		{
			age: 40,
			hireDate: "2026-04-01",
			lastCheckupDate: null,
		},
		DEMO_DATE,
	);
	assert.equal(result.isEligible, false);
	assert.equal(result.rule, "Rule_Tenure_Under_11M");
	assert.ok(monthsBetween("2026-04-01", DEMO_DATE) < MIN_TENURE_MONTHS);
});

test("tenure >= 11 months and never had AHC is eligible", () => {
	const result = evaluateEligibility(
		{
			age: 28,
			hireDate: "2025-01-01",
			lastCheckupDate: null,
		},
		DEMO_DATE,
	);
	assert.equal(result.isEligible, true);
	assert.equal(result.rule, "Rule_Never_Had_Ahc");
});

test("age >= 35 uses a 1-year gap", () => {
	assert.equal(checkupGapMonths(ANNUAL_ELIGIBILITY_AGE), 12);
	assert.equal(checkupGapMonths(50), 12);

	const withinGap = evaluateEligibility(
		{
			age: 40,
			hireDate: "2015-01-01",
			lastCheckupDate: "2026-06-01",
		},
		DEMO_DATE,
	);
	assert.equal(withinGap.isEligible, false);
	assert.equal(withinGap.rule, "Rule_Cooldown_Active");
	assert.equal(withinGap.gapMonths, 12);

	const beyondGap = evaluateEligibility(
		{
			age: 40,
			hireDate: "2015-01-01",
			lastCheckupDate: "2025-11-01",
		},
		DEMO_DATE,
	);
	assert.equal(beyondGap.isEligible, true);
	assert.equal(beyondGap.rule, "Rule_Gap_Exceeded_Annual");
});

test("age under 35 uses a 2-year gap", () => {
	assert.equal(checkupGapMonths(34), 24);

	const withinGap = evaluateEligibility(
		{
			age: 30,
			hireDate: "2015-01-01",
			lastCheckupDate: "2025-06-01",
		},
		DEMO_DATE,
	);
	assert.equal(withinGap.isEligible, false);
	assert.equal(withinGap.rule, "Rule_Cooldown_Active");
	assert.equal(withinGap.gapMonths, 24);

	const beyondGap = evaluateEligibility(
		{
			age: 30,
			hireDate: "2015-01-01",
			lastCheckupDate: "2024-11-01",
		},
		DEMO_DATE,
	);
	assert.equal(beyondGap.isEligible, true);
	assert.equal(beyondGap.rule, "Rule_Gap_Exceeded_Biennial");
});

test("statutory 40+ flag only for eligible employees aged 40+", () => {
	assert.equal(
		evaluateEligibility({
			age: 45,
			hireDate: "2015-01-01",
			lastCheckupDate: null,
		}).isStatutory40Plus,
		true,
	);
	assert.equal(
		evaluateEligibility({
			age: 39,
			hireDate: "2015-01-01",
			lastCheckupDate: null,
		}).isStatutory40Plus,
		false,
	);
	assert.equal(
		evaluateEligibility({
			age: 50,
			hireDate: "2026-08-01",
			lastCheckupDate: null,
		}).isStatutory40Plus,
		false,
	);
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
