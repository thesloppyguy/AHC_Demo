import type { Locale } from "@repo/i18n";

export interface EmailAttachment {
	filename: string;
	contentType: string;
	/** File content, base64-encoded. */
	contentBase64: string;
}

export interface SendEmailParams {
	to: string;
	subject: string;
	text: string;
	html?: string;
	attachments?: EmailAttachment[];
}

export type SendEmailHandler = (params: SendEmailParams) => Promise<void>;

export interface MailProvider {
	send: SendEmailHandler;
}

export type BaseMailProps = {
	locale: Locale;
	translations: any;
};
