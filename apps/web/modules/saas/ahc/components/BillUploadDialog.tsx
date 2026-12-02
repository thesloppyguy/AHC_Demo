"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Calendar } from "@repo/ui/calendar";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/dialog";
import { FileUpload } from "@repo/ui/file-upload";
import { Input } from "@repo/ui/input";
import { Label } from "@repo/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Textarea } from "@repo/ui/textarea";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format, isValid, parse } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { filesToUpload } from "./ClaimParts";

const PROVIDER_OPTIONS = [
	{ value: "HCL Healthcare", hint: "Cashless network" },
	{ value: "MediBuddy", hint: "Cashless network" },
	{ value: "Apollo", hint: "Cashless network" },
	{ value: "Self", hint: "Other hospital, reimbursed" },
] as const;
const PROVIDERS = PROVIDER_OPTIONS.map((p) => p.value).filter(
	(p) => p !== "Self",
);

type Extracted = {
	provider: string;
	billDate: string;
	amount: string;
	confidence: number;
};

const MONTHS = [
	"jan",
	"feb",
	"mar",
	"apr",
	"may",
	"jun",
	"jul",
	"aug",
	"sep",
	"oct",
	"nov",
	"dec",
];

const DATE_VALUE_FORMAT = "yyyy-MM-dd";

/**
 * Date picker for the bill date. The value stays a YYYY-MM-DD string so the
 * extracted field and the submit payload don't change shape.
 */
function BillDatePicker({
	value,
	onChange,
}: {
	value: string;
	onChange: (next: string) => void;
}) {
	const [open, setOpen] = useState(false);
	const parsed = value ? parse(value, DATE_VALUE_FORMAT, new Date()) : null;
	const selected = parsed && isValid(parsed) ? parsed : undefined;

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					variant="outline"
					className="w-full justify-start font-normal"
				>
					<CalendarIcon className="mr-2 size-4 opacity-60" />
					{selected ? (
						format(selected, "PPP")
					) : (
						<span className="text-muted-foreground">
							Pick a date
						</span>
					)}
				</Button>
			</PopoverTrigger>
			<PopoverContent className="w-auto p-0" align="start">
				<Calendar
					mode="single"
					selected={selected}
					defaultMonth={selected}
					onSelect={(date) => {
						if (date) {
							onChange(format(date, DATE_VALUE_FORMAT));
							setOpen(false);
						}
					}}
					autoFocus
				/>
			</PopoverContent>
		</Popover>
	);
}

/**
 * Demo extraction: reads provider, date and amount out of pasted bill text.
 * Confidence is the share of fields it could read. A real service would run
 * document AI here; the review step and the exception queue stay the same.
 */
export function extractBill(text: string): Extracted {
	const provider =
		PROVIDERS.find((p) => text.toLowerCase().includes(p.toLowerCase())) ??
		"";

	let billDate = "";
	const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
	const dmy = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
	const named = text.match(
		/\b(\d{1,2})[- ]([A-Za-z]{3})[a-z]*[- ,]+(20\d{2})\b/,
	);
	if (iso) billDate = iso[0];
	else if (dmy)
		billDate = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
	else if (named) {
		const m = MONTHS.indexOf(named[2].toLowerCase()) + 1;
		if (m > 0)
			billDate = `${named[3]}-${String(m).padStart(2, "0")}-${named[1].padStart(2, "0")}`;
	}

	const amountMatch = text.match(/(?:inr|rs\.?|₹)\s*([\d,]+(?:\.\d+)?)/i);
	const amount = amountMatch ? amountMatch[1].replace(/,/g, "") : "";

	const found = [provider, billDate, amount].filter(Boolean).length;
	return {
		provider,
		billDate,
		amount,
		confidence: Math.round((0.3 + (found / 3) * 0.68) * 100) / 100,
	};
}

/** Self-arranged check-up: add the bill, review what was read, submit. */
export function BillUploadDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const queryClient = useQueryClient();
	const upload = useMutation(orpc.ahc.me.uploadBill.mutationOptions());
	const [text, setText] = useState("");
	const [fields, setFields] = useState<Extracted | null>(null);
	const [files, setFiles] = useState<File[]>([]);

	/**
	 * One claim, several files (invoice, receipt, ...). Text files are read and
	 * combined; PDFs and photos cannot be read in this demo, so their details are
	 * entered by hand and a person reviews the claim.
	 */
	const onFiles = async (picked: File[]) => {
		setFiles(picked);
		setFields(null);
		if (picked.length === 0) {
			setText("");
			return;
		}
		const readable = picked.filter((f) => f.type.startsWith("text/"));
		const content = (await Promise.all(readable.map((f) => f.text()))).join(
			"\n",
		);
		const names = picked.map((f) => f.name).join(", ");
		setText(
			content
				? `[uploaded: ${names}]\n${content}`
				: `[uploaded: ${names}]`,
		);
		const hasUnreadable = readable.length < picked.length;
		const read = extractBill(content);
		setFields(
			hasUnreadable
				? { ...read, confidence: Math.min(read.confidence, 0.5) }
				: read,
		);
	};

	const submit = async () => {
		if (!fields) return;
		try {
			const res = await upload.mutateAsync({
				provider: fields.provider || null,
				billDate: fields.billDate || null,
				amount: fields.amount ? Number(fields.amount) : null,
				confidence: fields.confidence,
				rawText: text,
				// Keep the files so a reviewer can preview them.
				files: await filesToUpload(
					files.length > 0
						? files
						: [
								new File([text], "pasted-bill.txt", {
									type: "text/plain",
								}),
							],
				),
			});
			toast.success(
				res.status === "MATCHED"
					? "Bill accepted. Your record will be updated."
					: "Bill sent for review by the HR support team.",
			);
			queryClient.invalidateQueries();
			onOpenChange(false);
			setText("");
			setFields(null);
			setFiles([]);
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not submit");
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[85vh] grid-cols-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>Claim a self-arranged check-up</DialogTitle>
					<DialogDescription>
						Upload your bill. You can add more than one file, for
						example an invoice and a receipt. We read the provider,
						date and amount, you check them, then submit. Clear
						bills are accepted straight away; unclear ones go to a
						person.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-3">
					<FileUpload
						files={files}
						onFilesChange={onFiles}
						maxFiles={5}
						accept="image/*,.pdf,.txt,text/plain"
						maxSize={5 * 1024 * 1024}
						onReject={(msg) => toast.error(msg)}
						hint="PDF, photos or text files. Up to 5 files, 5 MB each."
					/>
					{files.length === 0 && (
						<>
							<Textarea
								value={text}
								onChange={(e) => {
									setText(e.target.value);
									setFields(null);
								}}
								rows={4}
								className="break-words"
								placeholder="Or paste the bill text, e.g. MediBuddy Health Check Invoice. Date 20-Nov-2026. Total INR 4,200."
							/>
							<Button
								variant="outline"
								disabled={!text.trim()}
								onClick={() => setFields(extractBill(text))}
							>
								Read the bill
							</Button>
						</>
					)}
				</div>

				{fields && (
					<div className="space-y-3 rounded-xl border p-3">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<span className="font-medium text-sm">
								What we read
							</span>
							<Badge
								variant={
									fields.confidence >= 0.8
										? "secondary"
										: "destructive"
								}
							>
								{fields.confidence >= 0.8
									? `${Math.round(fields.confidence * 100)}% sure`
									: "Needs review"}
							</Badge>
						</div>
						{files.some((f) => !f.type.startsWith("text/")) && (
							<p className="text-muted-foreground text-xs">
								We cannot read this file automatically. Enter
								the details from your bill; a person will review
								the claim.
							</p>
						)}
						<div className="space-y-1">
							<Label>Provider</Label>
							<div className="flex flex-wrap gap-2">
								{PROVIDER_OPTIONS.map((o) => (
									<Button
										key={o.value}
										type="button"
										size="sm"
										title={o.hint}
										variant={
											fields.provider === o.value
												? "default"
												: "outline"
										}
										onClick={() =>
											setFields({
												...fields,
												provider: o.value,
											})
										}
									>
										{o.value}
									</Button>
								))}
							</div>
							<p className="text-muted-foreground text-xs">
								Pick Self if the hospital is not HCL Healthcare,
								MediBuddy or Apollo.
							</p>
						</div>
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 [&>*]:min-w-0">
							<div className="space-y-1">
								<Label>Bill date</Label>
								<BillDatePicker
									value={fields.billDate}
									onChange={(billDate) =>
										setFields({ ...fields, billDate })
									}
								/>
							</div>
							<div className="space-y-1">
								<Label>Amount (INR)</Label>
								<Input
									value={fields.amount}
									onChange={(e) =>
										setFields({
											...fields,
											amount: e.target.value,
										})
									}
								/>
							</div>
						</div>
						<p className="text-muted-foreground text-xs">
							Demo extraction. Only the status, date, provider and
							amount are kept. No clinical results.
						</p>
					</div>
				)}

				<DialogFooter>
					<Button variant="ghost" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button
						disabled={!fields?.provider || upload.isPending}
						onClick={submit}
					>
						Submit bill
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
