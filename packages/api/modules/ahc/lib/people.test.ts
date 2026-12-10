import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCampDemand } from "./camps.ts";
import { nearestCenters, resolveLocality } from "./geo.ts";
import { deriveCheckupStatus } from "./status.ts";

const base = {
	hasActiveAppointment: false,
	lastCheckupDate: null as string | null,
	age: 30,
	hireDate: "2020-01-01",
	asOf: "2026-12-02",
};

test("status: pending, scheduled, completed", () => {
	assert.equal(deriveCheckupStatus(base), "PENDING");
	assert.equal(
		deriveCheckupStatus({ ...base, hasActiveAppointment: true }),
		"SCHEDULED",
	);
	assert.equal(
		deriveCheckupStatus({ ...base, isCompleted: true }),
		"COMPLETED",
	);
	assert.equal(
		deriveCheckupStatus({
			...base,
			age: 40,
			lastCheckupDate: "2026-06-01",
		}),
		"COMPLETED",
	);
});

test("status: short tenure is not eligible; cooldown is completed", () => {
	assert.equal(
		deriveCheckupStatus({
			...base,
			hireDate: "2026-08-01",
		}),
		"NOT_ELIGIBLE",
	);
	assert.equal(
		deriveCheckupStatus({
			...base,
			age: 30,
			lastCheckupDate: "2025-06-01",
		}),
		"COMPLETED",
	);
});

test("geo: resolves locality and nearest centre", () => {
	const loc = resolveLocality("12 MG Road, Whitefield, Bengaluru");
	assert.equal(loc?.locality, "Whitefield");
	assert.equal(nearestCenters(loc!, 1)[0]?.centerId, "MC-002");
	assert.equal(resolveLocality("Atlantis"), null);
});

test("camps: threshold decides suggestion", () => {
	const [a, b] = buildCampDemand([
		{ city: "Mumbai", locality: "Thane", count: 12 },
		{ city: "Delhi", locality: "Dwarka", count: 4 },
	]);
	assert.equal(a?.status, "SUGGEST_CAMP");
	assert.equal(b?.status, "BUILDING");
	assert.match(b?.rationale ?? "", /4 of 10/);
});
