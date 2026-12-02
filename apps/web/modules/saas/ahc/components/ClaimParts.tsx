"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useQuery } from "@tanstack/react-query";
import {
	DownloadIcon,
	FileTextIcon,
	LockIcon,
	MessageSquareIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

// --- Files ------------------------------------------------------------------

export type UploadPayload = { name: string; mimeType: string; base64: string };

/** Reads files into base64 for the API (kept small: the dialogs cap size and count). */
export async function filesToUpload(files: File[]): Promise<UploadPayload[]> {
	return await Promise.all(
		files.map(async (f) => {
			const bytes = new Uint8Array(await f.arrayBuffer());
			let binary = "";
			const chunk = 0x8000;
			for (let i = 0; i < bytes.length; i += chunk) {
				binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
			}
			return {
				name: f.name,
				mimeType: f.type || "application/octet-stream",
				base64: btoa(binary),
			};
		}),
	);
}

export type ClaimFile = {
	id: string;
	kind: string;
	name: string;
	mimeType: string;
	size: number;
	locked: boolean;
};

const formatSize = (bytes: number) =>
	bytes < 1024 * 1024
		? `${Math.max(1, Math.round(bytes / 1024))} KB`
		: `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

function decodeBase64(base64: string): Uint8Array<ArrayBuffer> {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

/** Shows one file: image, PDF, or text inline; anything else as a download. */
function FilePreviewPane({ file }: { file: ClaimFile }) {
	const { data, isPending, isError, error } = useQuery({
		...orpc.ahc.claims.file.queryOptions({ input: { id: file.id } }),
		enabled: !file.locked,
	});
	const blobUrl = useMemo(() => {
		if (!data) {
			return null;
		}
		return URL.createObjectURL(
			new Blob([decodeBase64(data.base64)], { type: data.mimeType }),
		);
	}, [data]);
	useEffect(
		() => () => {
			if (blobUrl) {
				URL.revokeObjectURL(blobUrl);
			}
		},
		[blobUrl],
	);

	if (file.locked) {
		return (
			<div className="flex items-center gap-2 rounded-lg border border-dashed p-4 text-muted-foreground text-sm">
				<LockIcon className="size-4" />
				The employee has not given consent to open this report.
			</div>
		);
	}
	if (isPending) {
		return <div className="h-48 animate-pulse rounded-lg bg-muted" />;
	}
	if (isError || !data || !blobUrl) {
		return (
			<p className="text-destructive text-sm">
				{error instanceof Error
					? error.message
					: "Could not open this file."}
			</p>
		);
	}
	if (data.mimeType.startsWith("image/")) {
		return (
			// biome-ignore lint/performance/noImgElement: blob URL, not optimisable
			<img
				src={blobUrl}
				alt={data.name}
				className="max-h-96 w-full rounded-lg border object-contain"
			/>
		);
	}
	if (data.mimeType === "application/pdf") {
		return (
			<iframe
				src={blobUrl}
				title={data.name}
				className="h-96 w-full rounded-lg border"
			/>
		);
	}
	if (data.mimeType.startsWith("text/")) {
		return (
			<pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-3 text-xs">
				{new TextDecoder().decode(decodeBase64(data.base64))}
			</pre>
		);
	}
	return (
		<Button asChild variant="outline" size="sm">
			<a href={blobUrl} download={data.name}>
				<DownloadIcon className="size-4" />
				Download {data.name}
			</a>
		</Button>
	);
}

/** A list of files with an inline preview of the one that is selected. */
export function ClaimFiles({
	files,
	emptyText,
}: {
	files: ClaimFile[];
	emptyText: string;
}) {
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const selected = files.find((f) => f.id === selectedId) ?? null;

	if (files.length === 0) {
		return <p className="text-muted-foreground text-sm">{emptyText}</p>;
	}
	return (
		<div className="space-y-2">
			<ul className="space-y-1.5">
				{files.map((f) => (
					<li key={f.id}>
						<button
							type="button"
							onClick={() =>
								setSelectedId(f.id === selectedId ? null : f.id)
							}
							className={`flex w-full min-w-0 items-center gap-2 rounded-lg border p-2 text-left text-sm transition-colors hover:bg-muted/50 ${f.id === selectedId ? "border-primary bg-primary/5" : ""}`}
						>
							{f.locked ? (
								<LockIcon className="size-4 shrink-0 text-muted-foreground" />
							) : (
								<FileTextIcon className="size-4 shrink-0 text-primary" />
							)}
							<span className="min-w-0 flex-1 truncate">
								{f.name}
							</span>
							<span className="shrink-0 text-muted-foreground text-xs">
								{formatSize(f.size)}
							</span>
							<span className="shrink-0 text-primary text-xs">
								{f.id === selectedId ? "Hide" : "Preview"}
							</span>
						</button>
					</li>
				))}
			</ul>
			{selected && <FilePreviewPane key={selected.id} file={selected} />}
		</div>
	);
}

// --- Timeline ---------------------------------------------------------------

export type ClaimNote = {
	id: string;
	author: string;
	authorRole: string;
	kind: string;
	message: string;
	createdAt: string;
};

const KIND_LABEL: Record<string, string> = {
	ACTION_REQUEST: "Needs action",
	COMMENT: "Comment",
	REPLY: "Reply",
	DECISION: "Decision",
	SYSTEM: "Update",
};

const KIND_STYLE: Record<string, string> = {
	ACTION_REQUEST: "bg-orange-500/20 text-orange-800 dark:text-orange-300",
	DECISION: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
};

const formatWhen = (iso: string) =>
	new Date(iso).toLocaleDateString("en-GB", {
		day: "2-digit",
		month: "short",
		year: "numeric",
	});

/** The conversation on a claim, oldest first. `viewer` decides whether "You" is the employee or the reviewer. */
export function ClaimTimeline({
	notes,
	viewer,
}: {
	notes: ClaimNote[];
	viewer: "EMPLOYEE" | "ADMIN";
}) {
	if (notes.length === 0) {
		return (
			<p className="text-muted-foreground text-sm">
				Nothing has happened on this claim yet.
			</p>
		);
	}
	return (
		<ol className="space-y-3">
			{notes.map((n) => {
				const who =
					n.authorRole === viewer
						? "You"
						: n.authorRole === "SYSTEM"
							? "System"
							: n.authorRole === "ADMIN"
								? "HR reviewer"
								: "Employee";
				return (
					<li key={n.id} className="flex gap-3">
						<MessageSquareIcon className="mt-1 size-4 shrink-0 text-muted-foreground" />
						<div className="min-w-0 flex-1 space-y-1">
							<div className="flex flex-wrap items-center gap-2 text-xs">
								<span className="font-medium text-sm">
									{who}
								</span>
								<Badge
									className={KIND_STYLE[n.kind] ?? ""}
									variant="outline"
								>
									{KIND_LABEL[n.kind] ?? n.kind}
								</Badge>
								<span className="text-muted-foreground">
									{formatWhen(n.createdAt)}
								</span>
							</div>
							<p className="whitespace-pre-wrap break-words text-sm">
								{n.message}
							</p>
						</div>
					</li>
				);
			})}
		</ol>
	);
}
