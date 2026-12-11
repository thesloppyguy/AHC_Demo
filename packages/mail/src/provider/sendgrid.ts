import { config } from "@repo/config";
import type { SendEmailHandler } from "../../types";

const SENDGRID_URL = "https://api.sendgrid.com/v3/mail/send";

/** Sends through the SendGrid v3 REST API (no SDK dependency). */
export const send: SendEmailHandler = async ({
	to,
	subject,
	html,
	text,
	attachments,
}) => {
	const apiKey = process.env.SENDGRID_API_KEY?.trim();
	if (!apiKey) {
		throw new Error("SENDGRID_API_KEY is not configured");
	}

	// SendGrid requires text/plain before text/html and rejects empty content.
	const content: { type: string; value: string }[] = [];
	if (text) content.push({ type: "text/plain", value: text });
	if (html) content.push({ type: "text/html", value: html });
	if (content.length === 0) {
		content.push({ type: "text/plain", value: subject });
	}

	const response = await fetch(SENDGRID_URL, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${apiKey}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			personalizations: [{ to: [{ email: to }] }],
			from: { email: config.mails.from, name: config.mails.fromName },
			subject,
			content,
			attachments: attachments?.map((a) => ({
				content: a.contentBase64,
				filename: a.filename,
				type: a.contentType,
				disposition: "attachment",
			})),
		}),
	});

	if (!response.ok) {
		const detail = await response.text().catch(() => "");
		throw new Error(`SendGrid ${response.status}: ${detail.slice(0, 500)}`);
	}
};
