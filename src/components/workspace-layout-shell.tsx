"use client"

import type { ReactNode } from "react"
import { usePathname } from "next/navigation"
import { workspaceLocationFromPath } from "@/components/workspace-routes"
import { CorridorWorkspace } from "@/components/corridor-workspace"
import type { ThemePreference } from "@/lib/theme-preference"

export function WorkspaceLayoutShell({
	children,
	initialTheme,
}: {
	children: ReactNode
	initialTheme: ThemePreference
}) {
	const pathname = usePathname()
	if (!workspaceLocationFromPath(pathname)) return children

	return <CorridorWorkspace initialTheme={initialTheme} />
}
