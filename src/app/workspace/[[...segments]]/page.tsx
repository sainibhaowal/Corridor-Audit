import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { CorridorWorkspace } from "@/components/corridor-workspace"
import { workspaceLocationFromSegments } from "@/components/workspace-routes"

const ROUTE_TITLES: Record<string, string> = {
	"live-agent-stream": "Live Agent Stream",
	"data-sources": "Data Sources",
	"raw-data-vault": "Raw Data Vault",
	"corridor-summary": "Corridor Summary",
	"settings/profile": "User Profile",
	"settings/providers": "AI Providers",
	"settings/approval-gates": "Approval Gates",
	"settings/workspace": "Workspace Settings",
	"settings/team": "Team Settings",
	"settings/data-retention": "Data Retention",
}

export async function generateMetadata({
	params,
}: {
	params: Promise<{ segments?: string[] }>
}): Promise<Metadata> {
	const { segments } = await params
	const title = ROUTE_TITLES[(segments ?? []).join("/")]
	return title ? { title: `${title} | CorridorAudit` } : { title: "Not Found | CorridorAudit" }
}

export default async function WorkspaceRoute({
	params,
}: {
	params: Promise<{ segments?: string[] }>
}) {
	const { segments } = await params
	const location = workspaceLocationFromSegments(segments)
	if (!location) notFound()
	return <CorridorWorkspace initialView={location.view} initialSettingsSection={location.settingsSection} />
}
