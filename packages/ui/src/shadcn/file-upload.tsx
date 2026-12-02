"use client";

import { FileTextIcon, UploadCloudIcon, XIcon } from "lucide-react";
import * as React from "react";
import { cn } from "../utils";
import { Button } from "./button";

type FileUploadProps = {
	/** Selected files (controlled). */
	files: File[];
	onFilesChange: (files: File[]) => void;
	/** How many files can be added. Defaults to 1. */
	maxFiles?: number;
	/** Native accept string, e.g. "image/*,.pdf". */
	accept?: string;
	/** Maximum size per file in bytes. Larger files are rejected through `onReject`. */
	maxSize?: number;
	onReject?: (reason: string) => void;
	disabled?: boolean;
	hint?: string;
	className?: string;
};

const formatSize = (bytes: number) =>
	bytes < 1024 * 1024
		? `${Math.max(1, Math.round(bytes / 1024))} KB`
		: `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const sameFile = (a: File, b: File) =>
	a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

/**
 * Drag-and-drop file picker in the shadcn style. Picks one or several files,
 * lists them with a remove button each, and hides the drop zone once full.
 */
function FileUpload({
	files,
	onFilesChange,
	maxFiles = 1,
	accept,
	maxSize,
	onReject,
	disabled,
	hint,
	className,
}: FileUploadProps) {
	const inputRef = React.useRef<HTMLInputElement>(null);
	const [dragging, setDragging] = React.useState(false);
	const multiple = maxFiles > 1;
	const full = files.length >= maxFiles;

	const take = (picked: FileList | File[] | null | undefined) => {
		const incoming = Array.from(picked ?? []);
		if (incoming.length === 0) {
			return;
		}
		const next = [...files];
		for (const f of incoming) {
			if (maxSize && f.size > maxSize) {
				onReject?.(`${f.name} is larger than ${formatSize(maxSize)}.`);
				continue;
			}
			if (next.some((existing) => sameFile(existing, f))) {
				continue;
			}
			if (next.length >= maxFiles) {
				onReject?.(
					`You can add up to ${maxFiles} file${maxFiles === 1 ? "" : "s"}.`,
				);
				break;
			}
			next.push(f);
		}
		onFilesChange(next);
		if (inputRef.current) {
			inputRef.current.value = "";
		}
	};

	return (
		<div className={cn("w-full min-w-0 space-y-2", className)}>
			{!full && (
				<button
					type="button"
					disabled={disabled}
					onClick={() => inputRef.current?.click()}
					onDragOver={(e) => {
						e.preventDefault();
						setDragging(true);
					}}
					onDragLeave={() => setDragging(false)}
					onDrop={(e) => {
						e.preventDefault();
						setDragging(false);
						if (!disabled) {
							take(e.dataTransfer.files);
						}
					}}
					className={cn(
						"flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-center transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
						dragging && "border-primary bg-primary/5",
					)}
				>
					<UploadCloudIcon className="size-6 text-muted-foreground" />
					<span className="font-medium text-sm">
						{multiple
							? "Drop files here, or click to choose"
							: "Drop a file here, or click to choose"}
					</span>
					{hint && (
						<span className="text-muted-foreground text-xs">
							{hint}
						</span>
					)}
					<input
						ref={inputRef}
						type="file"
						accept={accept}
						multiple={multiple}
						className="sr-only"
						tabIndex={-1}
						disabled={disabled}
						onChange={(e) => take(e.target.files)}
					/>
				</button>
			)}

			{files.length > 0 && (
				<ul className="space-y-2">
					{files.map((file) => (
						<li
							key={`${file.name}-${file.size}-${file.lastModified}`}
							className="flex w-full min-w-0 items-center gap-3 rounded-lg border bg-muted/30 p-3"
						>
							<FileTextIcon className="size-5 shrink-0 text-primary" />
							<div className="min-w-0 flex-1">
								<div className="truncate font-medium text-sm">
									{file.name}
								</div>
								<div className="text-muted-foreground text-xs">
									{formatSize(file.size)}
								</div>
							</div>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label={`Remove ${file.name}`}
								disabled={disabled}
								onClick={() =>
									onFilesChange(
										files.filter((f) => f !== file),
									)
								}
							>
								<XIcon className="size-4" />
							</Button>
						</li>
					))}
				</ul>
			)}
			{multiple && files.length > 0 && !full && (
				<p className="text-muted-foreground text-xs">
					{files.length} of {maxFiles} files added.
				</p>
			)}
		</div>
	);
}

export type { FileUploadProps };
export { FileUpload };
