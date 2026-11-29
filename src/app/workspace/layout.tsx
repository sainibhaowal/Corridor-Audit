import { cookies } from "next/headers"
import type { ReactNode } from "react"
import { WorkspaceLayoutShell } from "@/components/workspace-layout-shell"

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
	const savedTheme = (await cookies()).get("corridor-theme")?.value
	const initialTheme = savedTheme === "light" ? "light" : "dark"

	return <WorkspaceLayoutShell initialTheme={initialTheme}>{children}</WorkspaceLayoutShell>
}
