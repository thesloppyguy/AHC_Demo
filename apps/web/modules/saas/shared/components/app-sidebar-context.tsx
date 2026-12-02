"use client";

import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useMemo,
	useState,
} from "react";

type AppSidebarContextValue = {
	open: boolean;
	setOpen: (open: boolean) => void;
	toggle: () => void;
};

const AppSidebarContext = createContext<AppSidebarContextValue | null>(null);

export function AppSidebarProvider({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(true);
	const toggle = useCallback(() => setOpen((value) => !value), []);
	const value = useMemo(() => ({ open, setOpen, toggle }), [open, toggle]);

	return (
		<AppSidebarContext.Provider value={value}>
			{children}
		</AppSidebarContext.Provider>
	);
}

export function useAppSidebar() {
	const ctx = useContext(AppSidebarContext);
	if (!ctx) {
		throw new Error("useAppSidebar must be used within AppSidebarProvider");
	}
	return ctx;
}
