import type { EmailAttachment } from "../../types";
import { sendEmail } from "../util/send";
import { AHC_GUIDE_ATTACHMENTS } from "./guides.generated";

/** Content follows L&T's approved "AHC - Eligibility, Booking Details & Guidelines" mail. */
export const AHC_INFO_SUBJECT =
	"Annual Health Check-up (AHC) - Eligibility, Booking Details & Guidelines";

const PROVIDERS = [
	{ name: "MediBuddy", links: [["Website", "https://www.medibuddy.in/"]] },
	{ name: "Apollo Hospitals", links: [["Website", "https://www.apollo247.com/"]] },
	{
		name: "HCL Healthcare (Habit Health)",
		links: [
			["Website", "https://www.habithealth.com/"],
			["Mobile App", "https://qr-codes.io/sSKsTG"],
		],
	},
] as const;

const BOOKING_STEPS = [
	"Log in using the applicable registration details.",
	"Access the Annual Health Check-up facility.",
	"Select a convenient hospital or diagnostic centre.",
	"Check available appointment dates and time slots.",
	"Confirm your appointment and retain the booking confirmation.",
];

const GUIDELINES = [
	"The facility covers eligible employees and their spouses only. Parents and children are not covered.",
	"Any additional investigations requested by the employee or advised by a physician beyond the prescribed AHC package will not be covered. Such investigations can be availed on a direct payment basis.",
	"Employees posted or deputed overseas may complete their AHC during official visits or leave periods in India. The regular booking process will apply.",
	"Please ensure that your AHC completion details are recorded in the MyHealth system, as applicable.",
];

const escapeHtml = (value: string) =>
	value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");

const INTRO = [
	"As discussed, sharing the details of L&T's Annual Health Check-up (AHC) programme to help you plan and complete your health check-up.",
	"Regular preventive health check-ups play an important role in identifying potential health risks early and enabling timely medical intervention. As part of L&T's commitment to employee well-being, Annual Health Check-up facilities are made available through our empanelled healthcare service providers across India.",
];

export function buildAhcInfoEmail(input: { employeeName: string }): {
	subject: string;
	text: string;
	html: string;
	attachments: EmailAttachment[];
} {
	const name = input.employeeName.trim() || "Colleague";

	const text = [
		`Dear ${name},`,
		"",
		"It was nice speaking with you!",
		"",
		...INTRO.flatMap((p) => [p, ""]),
		"1. Available Service Providers",
		"You can avail your Annual Health Check-up through any of the following empanelled service providers:",
		"",
		...PROVIDERS.flatMap((p) => [
			p.name,
			...p.links.map(([label, url]) => `  * ${label}: ${url}`),
			"",
		]),
		"You can choose a convenient hospital or diagnostic centre from the available network, subject to the provider's location-wise availability.",
		"",
		"2. Eligibility Criteria",
		"The AHC facility is available to all covenanted employees and their eligible spouses, subject to the following criteria:",
		"  * Below 35 years: once in two financial years",
		"  * 35 years and above: once in every financial year",
		"",
		"Eligibility for New Joiners",
		"  * Employees aged 35 years and above become eligible after completing one year of service from their date of joining.",
		"  * Employees below 35 years become eligible after completing two years of service from their date of joining.",
		"",
		"3. Important Guidelines",
		"Please keep the following points in mind before booking:",
		...GUIDELINES.map((g) => `  * ${g}`),
		"",
		"4. Booking Instructions",
		"You can visit the respective service provider's website or mobile application:",
		...BOOKING_STEPS.map((s, i) => `  ${i + 1}. ${s}`),
		"",
		"Detailed booking guides for all three service providers are attached for your reference.",
		"",
		"5. Additional Healthcare Services",
		"Apart from the company-sponsored AHC package, all three service providers offer additional healthcare services. These can be availed on a direct payment basis, with the cost borne by the individual. We encourage you to make use of this facility and prioritise your health and well-being.",
		"",
		"If you need any further assistance or clarification, please feel free to reach out to your HR/Medical Services team.",
		"Wishing you good health!",
		"",
		"Regards,",
		"Heera",
		"L&T Annual Health Check-up Assistant",
		"Larsen & Toubro",
	].join("\n");

	const h2 = (t: string) =>
		`<h2 style="font-size:16px;color:#003a70;margin:24px 0 8px">${escapeHtml(t)}</h2>`;
	const p = (t: string) => `<p style="margin:0 0 12px">${escapeHtml(t)}</p>`;
	const ul = (items: readonly string[]) =>
		`<ul style="margin:0 0 12px;padding-left:20px">${items
			.map((i) => `<li style="margin-bottom:6px">${escapeHtml(i)}</li>`)
			.join("")}</ul>`;

	const providersHtml = PROVIDERS.map(
		(prov) =>
			`<p style="margin:0 0 4px"><strong>${escapeHtml(prov.name)}</strong></p>` +
			`<ul style="margin:0 0 12px;padding-left:20px">${prov.links
				.map(
					([label, url]) =>
						`<li>${escapeHtml(label)}: <a href="${url}" style="color:#0b5cab">${url}</a></li>`,
				)
				.join("")}</ul>`,
	).join("");

	const html = `<!DOCTYPE html>
<html lang="en"><body style="margin:0;padding:0;background:#f4f6f8">
<div style="max-width:640px;margin:0 auto;padding:24px;background:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222">
${p(`Dear ${name},`)}
${p("It was nice speaking with you!")}
${INTRO.map(p).join("\n")}
${h2("1. Available Service Providers")}
${p("You can avail your Annual Health Check-up through any of the following empanelled service providers:")}
${providersHtml}
${p("You can choose a convenient hospital or diagnostic centre from the available network, subject to the provider's location-wise availability.")}
${h2("2. Eligibility Criteria")}
${p("The AHC facility is available to all covenanted employees and their eligible spouses, subject to the following criteria:")}
<table style="border-collapse:collapse;margin:0 0 12px">
<tr><th style="border:1px solid #c9d1d9;padding:6px 12px;background:#eef2f6;text-align:left">Employee age</th><th style="border:1px solid #c9d1d9;padding:6px 12px;background:#eef2f6;text-align:left">AHC frequency</th></tr>
<tr><td style="border:1px solid #c9d1d9;padding:6px 12px">Below 35 years</td><td style="border:1px solid #c9d1d9;padding:6px 12px">Once in two financial years</td></tr>
<tr><td style="border:1px solid #c9d1d9;padding:6px 12px">35 years and above</td><td style="border:1px solid #c9d1d9;padding:6px 12px">Once in every financial year</td></tr>
</table>
<p style="margin:0 0 4px"><strong>Eligibility for New Joiners</strong></p>
${ul([
	"Employees aged 35 years and above become eligible after completing one year of service from their date of joining.",
	"Employees below 35 years become eligible after completing two years of service from their date of joining.",
])}
${h2("3. Important Guidelines")}
${p("Please keep the following points in mind before booking:")}
${ul(GUIDELINES)}
${h2("4. Booking Instructions")}
${p("You can visit the respective service provider's website or mobile application:")}
<ol style="margin:0 0 12px;padding-left:20px">${BOOKING_STEPS.map((s) => `<li style="margin-bottom:6px">${escapeHtml(s)}</li>`).join("")}</ol>
${p("Detailed booking guides for all three service providers are attached for your reference.")}
${h2("5. Additional Healthcare Services")}
${p("Apart from the company-sponsored AHC package, all three service providers offer additional healthcare services. These can be availed on a direct payment basis, with the cost borne by the individual. We encourage you to make use of this facility and prioritise your health and well-being.")}
${p("If you need any further assistance or clarification, please feel free to reach out to your HR/Medical Services team.")}
${p("Wishing you good health!")}
<p style="margin:16px 0 0">Regards,<br><strong>Heera</strong><br>L&amp;T Annual Health Check-up Assistant<br>Larsen &amp; Toubro</p>
</div>
</body></html>`;

	return {
		subject: AHC_INFO_SUBJECT,
		text,
		html,
		attachments: AHC_GUIDE_ATTACHMENTS,
	};
}

/** Sends the standard AHC information mail. Resolves true only if the provider accepted it. */
export async function sendAhcInfoEmail(input: {
	to: string;
	employeeName: string;
}): Promise<boolean> {
	return sendEmail({
		to: input.to,
		...buildAhcInfoEmail({ employeeName: input.employeeName }),
	});
}
