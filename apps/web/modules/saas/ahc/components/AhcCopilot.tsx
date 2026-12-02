"use client";

import { useChat } from "@ai-sdk/react";
import { Button } from "@repo/ui/button";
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
	useState,
} from "react";

type AhcCopilotContextValue = {
	open: boolean;
	setOpen: (open: boolean) => void;
	/** Opens the panel and sends this prompt to the AHC agent. */
	ask: (prompt: string) => void;
	pendingPrompt: string | null;
	consumePrompt: () => void;
};

const AhcCopilotContext = createContext<AhcCopilotContextValue | null>(null);

export function AhcCopilotProvider({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(false);
	const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);

	const ask = useCallback((prompt: string) => {
		setOpen(true);
		setPendingPrompt(prompt);
	}, []);
	const consumePrompt = useCallback(() => setPendingPrompt(null), []);

	const value = useMemo(
		() => ({ open, setOpen, ask, pendingPrompt, consumePrompt }),
		[open, ask, pendingPrompt, consumePrompt],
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

/** Right-hand agent panel. Streams from /api/ahc-agent (Claude + AHC tools). */
export function AhcCopilotPanel() {
	const { open, setOpen, pendingPrompt, consumePrompt } = useAhcCopilot();
	const [input, setInput] = useState("");
	const { messages, sendMessage, status } = useChat({
		transport: new DefaultChatTransport({ api: "/api/ahc-agent" }),
	});
	const busy = status === "submitted" || status === "streaming";

	const send = useCallback(
		(text: string) => {
			const trimmed = text.trim();
			if (!trimmed || busy) return;
			sendMessage({ text: trimmed });
			setInput("");
		},
		[busy, sendMessage],
	);

	useEffect(() => {
		if (open && pendingPrompt) {
			send(pendingPrompt);
			consumePrompt();
		}
	}, [open, pendingPrompt, send, consumePrompt]);

	return (
		<aside
			aria-label="AHC agent"
			className={cn(
				"fixed inset-y-0 right-0 z-40 flex w-[380px] max-w-full flex-col border-l border-border bg-card shadow-xl transition-transform duration-200",
				open ? "translate-x-0" : "translate-x-full",
			)}
		>
			<header className="flex h-14 items-center justify-between border-b border-border px-4">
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
								onClick={() => send(s)}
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
					send(input);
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
							send(input);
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
		</aside>
	);
}
