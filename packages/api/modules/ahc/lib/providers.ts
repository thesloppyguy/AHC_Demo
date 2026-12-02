/**
 * Provider networks for the AHC. Three are cashless (the employee pays nothing,
 * the network bills the company directly); the fourth is self-arranged, where
 * the employee pays and claims a reimbursement against the bill.
 */

export const PROVIDER_NETWORKS = [
	"HCL",
	"MEDIBUDDY",
	"APOLLO",
	"SELF",
] as const;
export type ProviderNetwork = (typeof PROVIDER_NETWORKS)[number];
export type PaymentMode = "CASHLESS" | "REIMBURSEMENT";

export const NETWORK_INFO: Record<
	ProviderNetwork,
	{ label: string; paymentMode: PaymentMode }
> = {
	HCL: { label: "HCL Healthcare", paymentMode: "CASHLESS" },
	MEDIBUDDY: { label: "MediBuddy", paymentMode: "CASHLESS" },
	APOLLO: { label: "Apollo", paymentMode: "CASHLESS" },
	SELF: { label: "Self-arranged", paymentMode: "REIMBURSEMENT" },
};

export const paymentModeFor = (network: ProviderNetwork): PaymentMode =>
	NETWORK_INFO[network].paymentMode;

/** Maps a diagnostic centre name (e.g. "Apollo Diagnostics - Saket") to its network. */
export function networkForPartner(
	partner: string | null | undefined,
): ProviderNetwork {
	if (!partner) return "SELF";
	const p = partner.toLowerCase();
	if (p.includes("apollo")) return "APOLLO";
	if (p.includes("medibuddy")) return "MEDIBUDDY";
	if (p.includes("hcl")) return "HCL";
	if (
		["thyrocare", "srl", "lal path", "metropolis", "orange health"].some(
			(k) => p.includes(k),
		)
	) {
		return "MEDIBUDDY";
	}
	// Remaining independent centres are served through HCL Healthcare.
	return "HCL";
}

/** Maps a bill's issuer text (IDP output) to a network; unknown issuers are self-arranged. */
export function networkForBillIssuer(
	issuer: string | null | undefined,
): ProviderNetwork {
	if (!issuer) return "SELF";
	const i = issuer.toLowerCase();
	if (i.includes("medibuddy")) return "MEDIBUDDY";
	if (i.includes("apollo")) return "APOLLO";
	if (i.includes("hcl")) return "HCL";
	return "SELF";
}
