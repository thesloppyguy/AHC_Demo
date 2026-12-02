/**
 * Geography for the AHC demo (pure, no I/O). Slot data only carries a city and
 * a locality inside the centre name, so we keep a small catalog of localities
 * and centre coordinates. Coordinates are approximate and for demo use only.
 */

export const CAMP_THRESHOLD = 10;

export type Locality = {
	city: string;
	locality: string;
	lat: number;
	lng: number;
};

export type CenterGeo = {
	centerId: string;
	name: string;
	city: string;
	lat: number;
	lng: number;
};

export const LOCALITIES: Locality[] = [
	{ city: "Bengaluru", locality: "Koramangala", lat: 12.9352, lng: 77.6245 },
	{ city: "Bengaluru", locality: "Whitefield", lat: 12.9698, lng: 77.7499 },
	{ city: "Bengaluru", locality: "Indiranagar", lat: 12.9784, lng: 77.6408 },
	{
		city: "Bengaluru",
		locality: "Electronic City",
		lat: 12.8452,
		lng: 77.6602,
	},
	{ city: "Bengaluru", locality: "Hebbal", lat: 13.0358, lng: 77.597 },
	{ city: "Chennai", locality: "T Nagar", lat: 13.0418, lng: 80.2341 },
	{ city: "Chennai", locality: "Adyar", lat: 13.0012, lng: 80.2565 },
	{ city: "Chennai", locality: "Guindy", lat: 13.0067, lng: 80.2206 },
	{
		city: "Chennai",
		locality: "OMR Sholinganallur",
		lat: 12.901,
		lng: 80.2279,
	},
	{ city: "Delhi", locality: "Connaught Place", lat: 28.6315, lng: 77.2167 },
	{ city: "Delhi", locality: "Saket", lat: 28.5245, lng: 77.2066 },
	{ city: "Delhi", locality: "Dwarka", lat: 28.5921, lng: 77.046 },
	{ city: "Delhi", locality: "Rohini", lat: 28.7495, lng: 77.0565 },
	{ city: "Hyderabad", locality: "Gachibowli", lat: 17.4401, lng: 78.3489 },
	{
		city: "Hyderabad",
		locality: "Banjara Hills",
		lat: 17.4126,
		lng: 78.4482,
	},
	{ city: "Hyderabad", locality: "Kukatpally", lat: 17.4948, lng: 78.3996 },
	{ city: "Hyderabad", locality: "Uppal", lat: 17.4058, lng: 78.5591 },
	{ city: "Kochi", locality: "Edappally", lat: 10.0261, lng: 76.3087 },
	{ city: "Kochi", locality: "Kakkanad", lat: 10.0159, lng: 76.3419 },
	{ city: "Kochi", locality: "Fort Kochi", lat: 9.9658, lng: 76.2421 },
	{ city: "Mumbai", locality: "Andheri", lat: 19.1136, lng: 72.8697 },
	{ city: "Mumbai", locality: "Powai", lat: 19.1176, lng: 72.906 },
	{ city: "Mumbai", locality: "Thane", lat: 19.2183, lng: 72.9781 },
	{ city: "Mumbai", locality: "Navi Mumbai", lat: 19.033, lng: 73.0297 },
	{ city: "Pune", locality: "Hinjewadi", lat: 18.5913, lng: 73.7389 },
	{ city: "Pune", locality: "Kothrud", lat: 18.5074, lng: 73.8077 },
	{ city: "Pune", locality: "Baner", lat: 18.559, lng: 73.7868 },
	{ city: "Pune", locality: "Viman Nagar", lat: 18.5679, lng: 73.9143 },
];

export const CENTERS: CenterGeo[] = [
	{
		centerId: "MC-001",
		name: "Apollo Diagnostics - Koramangala",
		city: "Bengaluru",
		lat: 12.9352,
		lng: 77.6245,
	},
	{
		centerId: "MC-002",
		name: "Orange Health Labs - Whitefield",
		city: "Bengaluru",
		lat: 12.9698,
		lng: 77.7499,
	},
	{
		centerId: "MC-003",
		name: "Apollo Diagnostics - Greams Road",
		city: "Chennai",
		lat: 13.0604,
		lng: 80.2512,
	},
	{
		centerId: "MC-004",
		name: "Hitech Diagnostic Centre - T Nagar",
		city: "Chennai",
		lat: 13.0418,
		lng: 80.2341,
	},
	{
		centerId: "MC-005",
		name: "Dr Lal PathLabs - Connaught Place",
		city: "Delhi",
		lat: 28.6315,
		lng: 77.2167,
	},
	{
		centerId: "MC-006",
		name: "Mahajan Imaging - Hauz Khas",
		city: "Delhi",
		lat: 28.5494,
		lng: 77.2001,
	},
	{
		centerId: "MC-007",
		name: "SRL Diagnostics - Saket",
		city: "Delhi",
		lat: 28.5245,
		lng: 77.2066,
	},
	{
		centerId: "MC-008",
		name: "Apollo Diagnostics - Gachibowli",
		city: "Hyderabad",
		lat: 17.4401,
		lng: 78.3489,
	},
	{
		centerId: "MC-009",
		name: "Lucid Medical Diagnostics - Banjara Hills",
		city: "Hyderabad",
		lat: 17.4126,
		lng: 78.4482,
	},
	{
		centerId: "MC-010",
		name: "Vijaya Diagnostic - Jubilee Hills",
		city: "Hyderabad",
		lat: 17.4326,
		lng: 78.4071,
	},
	{
		centerId: "MC-011",
		name: "DDRC SRL Diagnostics - Edappally",
		city: "Kochi",
		lat: 10.0261,
		lng: 76.3087,
	},
	{
		centerId: "MC-012",
		name: "Neuberg Diagnostics - Panampilly Nagar",
		city: "Kochi",
		lat: 9.9566,
		lng: 76.2988,
	},
	{
		centerId: "MC-013",
		name: "Apollo Diagnostics - Lower Parel",
		city: "Mumbai",
		lat: 18.9941,
		lng: 72.8258,
	},
	{
		centerId: "MC-014",
		name: "Metropolis Healthcare - Andheri",
		city: "Mumbai",
		lat: 19.1136,
		lng: 72.8697,
	},
	{
		centerId: "MC-015",
		name: "Suburban Diagnostics - Bandra",
		city: "Mumbai",
		lat: 19.0596,
		lng: 72.8295,
	},
	{
		centerId: "MC-016",
		name: "Thyrocare Wellness - Powai",
		city: "Mumbai",
		lat: 19.1176,
		lng: 72.906,
	},
	{
		centerId: "MC-017",
		name: "AG Diagnostics - Deccan",
		city: "Pune",
		lat: 18.5167,
		lng: 73.8415,
	},
	{
		centerId: "MC-018",
		name: "Ruby Hall Diagnostics - Viman Nagar",
		city: "Pune",
		lat: 18.5679,
		lng: 73.9143,
	},
	{
		centerId: "MC-019",
		name: "Thyrocare Wellness - Baner",
		city: "Pune",
		lat: 18.559,
		lng: 73.7868,
	},
];

const norm = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9 ]/g, " ")
		.replace(/\s+/g, " ")
		.trim();

export function haversineKm(
	a: { lat: number; lng: number },
	b: { lat: number; lng: number },
): number {
	const rad = (d: number) => (d * Math.PI) / 180;
	const dLat = rad(b.lat - a.lat);
	const dLng = rad(b.lng - a.lng);
	const h =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Resolves a free-text address to a catalog locality. Prefers a locality name
 * that appears in the address; falls back to a city match (first locality).
 */
export function resolveLocality(address: string): Locality | null {
	const text = ` ${norm(address)} `;
	const byName = LOCALITIES.find((l) =>
		text.includes(` ${norm(l.locality)} `),
	);
	if (byName) return byName;
	const byCity = LOCALITIES.find((l) => text.includes(` ${norm(l.city)} `));
	return byCity ?? null;
}

export type NearbyCenter = CenterGeo & { distanceKm: number };

/** Nearest centres to a point, closest first (same city only when possible). */
export function nearestCenters(
	from: { lat: number; lng: number; city?: string },
	limit = 3,
): NearbyCenter[] {
	const all = CENTERS.map((c) => ({
		...c,
		distanceKm: haversineKm(from, c),
	}));
	const pool = from.city ? all.filter((c) => c.city === from.city) : all;
	return (pool.length ? pool : all)
		.sort((a, b) => a.distanceKm - b.distanceKm)
		.slice(0, limit)
		.map((c) => ({ ...c, distanceKm: Math.round(c.distanceKm * 10) / 10 }));
}

export function centerByName(name: string): CenterGeo | undefined {
	return CENTERS.find((c) => c.name === name);
}
