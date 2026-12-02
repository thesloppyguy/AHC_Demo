"use client";

import { useChat } from "@ai-sdk/react";
import { Button } from "@repo/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@repo/ui/sheet";
import { Textarea } from "@repo/ui/textarea";
import { cn } from "@repo/ui/utils";
import { DefaultChatTransport } from "ai";
import { BotMessageSquareIcon, SendIcon, XIcon } from "lucide-react";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

const WIDTH_KEY = "ahc_copilot_width";
const DEFAULT_WIDTH = 400;
export const MIN_WIDTH = 320;
export const MAX_WIDTH = 640;

const clampWidth = (n: number) =>
	Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(n)));

function useIsMobile() {
	const [isMobile, setIsMobile] = useState(false);
	useEffect(() => {
		const media = window.matchMedia("(max-width: 767px)");
		const update = () => setIsMobile(media.matches);
		update();
		media.addEventListener("change", update);
		return () => media.removeEventListener("change", update);
	}, []);
	return isMobile;
}

type AhcCopilotContextValue = {
	open: boolean;
	setOpen: (open: boolean) => void;
	width: number;
	setWidth: (width: number) => void;
	/** Opens the panel and sends this prompt to the AHC agent. */
	ask: (prompt: string) => void;
	send: (text: string) => void;
	messages: ReturnType<typeof useChat>["messages"];
	busy: boolean;
};

const AhcCopilotContext = createContext<AhcCopilotContextValue | null>(null);

export function AhcCopilotProvider({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(false);
	const [width, setWidthState] = useState(DEFAULT_WIDTH);
	// Chat lives here so the conversation survives closing the panel.
	const { messages, sendMessage, status } = useChat({
		transport: new DefaultChatTransport({ api: "/api/ahc-agent" }),
	});
	const busy = status === "submitted" || status === "streaming";

	useEffect(() => {
		const n = Number(localStorage.getItem(WIDTH_KEY));
		if (Number.isFinite(n) && n > 0) setWidthState(clampWidth(n));
	}, []);

	const setWidth = useCallback((next: number) => {
		const w = clampWidth(next);
		setWidthState(w);
		localStorage.setItem(WIDTH_KEY, String(w));
	}, []);

	const send = useCallback(
		(text: string) => {
			const trimmed = text.trim();
			if (!trimmed || busy) return;
			sendMessage({ text: trimmed });
		},
		[busy, sendMessage],
	);

	const ask = useCallback(
		(prompt: string) => {
			setOpen(true);
			send(prompt);
		},
		[send],
	);

	const value = useMemo(
		() => ({ open, setOpen, width, setWidth, ask, send, messages, busy }),
		[open, width, setWidth, ask, send, messages, busy],
	);

	return (
		<AhcCopilotContext.Provider value={value}>
			{children}
		</AhcCopilotContext.Provider>
	);
}

export function useAhcCopilot() {
	const ctx = useContext(AhcCopilotContext);
	if (!ctx)
		throw new Error("useAhcCopilot must be used within AhcCopilotProvider");
	return ctx;
}

const SUGGESTIONS = [
	"Who are the open statutory 40+ cases?",
	"Draft an invite for EMP-1001 on email",
	"Suggest slots in Bengaluru",
	"Show camp plans awaiting Medical Officer approval",
];

function PanelBody() {
	const { setOpen, send, messages, busy } = useAhcCopilot();
	const [input, setInput] = useState("");
	const submit = (text: string) => {
		if (!text.trim() || busy) return;
		send(text);
		setInput("");
	};

	return (
		<div className="flex h-full min-h-0 flex-col overflow-hidden">
			<header className="flex h-14 shrink-0 items-center justify-between border-b border-border/70 px-4">
				<div className="flex items-center gap-2 font-medium">
					<BotMessageSquareIcon className="size-4" />
					AHC Completion Agent
				</div>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					aria-label="Close agent panel"
					onClick={() => setOpen(false)}
				>
					<XIcon className="size-4" />
				</Button>
			</header>

			<div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
				{messages.length === 0 && (
					<div className="space-y-2">
						<p className="text-muted-foreground">
							Dummy data only. The agent drafts and suggests; it
							never sends messages and never sees clinical
							results.
						</p>
						{SUGGESTIONS.map((s) => (
							<Button
								key={s}
								type="button"
								variant="outline"
								size="sm"
								className="w-full justify-start"
								onClick={() => submit(s)}
							>
								{s}
							</Button>
						))}
					</div>
				)}
				{messages.map((m) => (
					<div
						key={m.id}
						className={cn(
							"whitespace-pre-wrap rounded-xl px-3 py-2",
							m.role === "user"
								? "ml-8 bg-primary text-primary-foreground"
								: "mr-4 bg-muted",
						)}
					>
						{m.parts.map((part, i) => {
							if (part.type === "text") {
								return (
									<span key={`${m.id}-${i}`}>
										{part.text}
									</span>
								);
							}
							if (part.type.startsWith("tool-")) {
								const toolName = part.type.replace("tool-", "");
								return (
									<div
										key={`${m.id}-${i}`}
										className="mt-1 text-xs text-muted-foreground"
									>
										Used {toolName}
									</div>
								);
							}
							return null;
						})}
					</div>
				))}
			</div>

			<form
				className="flex gap-2 border-t border-border p-3"
				onSubmit={(e) => {
					e.preventDefault();
					submit(input);
				}}
			>
				<Textarea
					value={input}
					onChange={(e) => setInput(e.target.value)}
					placeholder="Ask about a case, draft an invite..."
					rows={2}
					className="min-h-0 resize-none"
					onKeyDown={(e) => {
						if (e.key === "Enter" && !e.shiftKey) {
							e.preventDefault();
							submit(input);
						}
					}}
				/>
				<Button
					type="submit"
					size="icon"
					disabled={busy || !input.trim()}
					aria-label="Send"
				>
					<SendIcon className="size-4" />
				</Button>
			</form>
		</div>
	);
}

function ResizeHandle() {
	const { setWidth } = useAhcCopilot();
	const dragging = useRef(false);

	useEffect(() => {
		const onMove = (e: MouseEvent) => {
			if (dragging.current) setWidth(window.innerWidth - e.clientX);
		};
		const onUp = () => {
			dragging.current = false;
			document.body.style.cursor = "";
			document.body.style.userSelect = "";
		};
		window.addEventListener("mousemove", onMove);
		window.addEventListener("mouseup", onUp);
		return () => {
			window.removeEventListener("mousemove", onMove);
			window.removeEventListener("mouseup", onUp);
		};
	}, [setWidth]);

	return (
		// biome-ignore lint/a11y/useSemanticElements: custom vertical resize handle
		// biome-ignore lint/a11y/useFocusableInteractive: mouse-drag resize only
		<div
			role="separator"
			aria-orientation="vertical"
			aria-valuenow={0}
			aria-label="Resize agent panel"
			className="group absolute inset-y-0 left-0 z-10 w-1.5 -translate-x-1/2 cursor-col-resize"
			onMouseDown={(e) => {
				e.preventDefault();
				dragging.current = true;
				document.body.style.cursor = "col-resize";
				document.body.style.userSelect = "none";
			}}
		>
			<div className="mx-auto h-full w-px bg-transparent transition-colors group-hover:bg-primary/40 group-active:bg-primary/60" />
		</div>
	);
}

/** Desktop right rail (sits beside <main>, resizable). */
export function AhcCopilotRail() {
	const { open, width } = useAhcCopilot();
	const isMobile = useIsMobile();
	if (isMobile || !open) return null;
	return (
		<aside
			aria-label="AHC agent"
			className="relative flex h-full min-h-0 shrink-0 flex-col overflow-hidden rounded-3xl border border-border/50 bg-card shadow-sm"
			style={{ width }}
		>
			<ResizeHandle />
			<PanelBody />
		</aside>
	);
}

/** Mobile drawer. */
export function AhcCopilotSheet() {
	const { open, setOpen } = useAhcCopilot();
	const isMobile = useIsMobile();
	if (!isMobile) return null;
	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetContent
				side="right"
				className="w-[min(100vw,24rem)] gap-0 p-0 sm:max-w-none [&>button]:hidden"
			>
				<SheetHeader className="sr-only">
					<SheetTitle>AHC agent</SheetTitle>
				</SheetHeader>
				<PanelBody />
			</SheetContent>
		</Sheet>
	);
}
