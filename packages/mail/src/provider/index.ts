import type { SendEmailHandler } from "../../types";
import { send as sendWithResend } from "./resend";
import { send as sendWithSendgrid } from "./sendgrid";

/** SendGrid when SENDGRID_API_KEY is set, otherwise Resend (template default). */
export const send: SendEmailHandler = (params) =>
	process.env.SENDGRID_API_KEY?.trim()
		? sendWithSendgrid(params)
		: sendWithResend(params);
