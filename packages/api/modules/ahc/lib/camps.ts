/** Camp demand rollup (pure): turns open request counts into suggestions. */
import { CAMP_THRESHOLD, LOCALITIES, nearestCenters } from "./geo.ts";

export type CampDemand = {
	city: string;
	locality: string;
	count: number;
	threshold: number;
	status: "SUGGEST_CAMP" | "BUILDING";
	nearestCenter: string | null;
	nearestCenterKm: number | null;
	rationale: string;
};

export function buildCampDemand(
	rows: ReadonlyArray<{ city: string; locality: string; count: number }>,
	threshold = CAMP_THRESHOLD,
): CampDemand[] {
	return rows
		.map((r) => {
			const loc = LOCALITIES.find(
				(l) => l.city === r.city && l.locality === r.locality,
			);
			const near = loc ? nearestCenters(loc, 1)[0] : undefined;
			const suggest = r.count >= threshold;
			const dist = near ? `${near.distanceKm} km` : "an unknown distance";
			const rationale = suggest
				? `${r.count} employees in ${r.locality} asked for a camp (threshold ${threshold}). Nearest centre is ${near?.name ?? "n/a"} at ${dist}. One on-site day replaces about ${r.count} separate trips and OD days.`
				: `${r.count} of ${threshold} needed in ${r.locality}. ${threshold - r.count} more requests would justify an on-site camp.`;
			return {
				city: r.city,
				locality: r.locality,
				count: r.count,
				threshold,
				status: suggest
					? ("SUGGEST_CAMP" as const)
					: ("BUILDING" as const),
				nearestCenter: near?.name ?? null,
				nearestCenterKm: near?.distanceKm ?? null,
				rationale,
			};
		})
		.sort((a, b) => b.count - a.count);
}
