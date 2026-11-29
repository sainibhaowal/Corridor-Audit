export type WorkspaceView = "stream" | "inbound" | "vault" | "summary" | "settings"
export type WorkspaceSettingsSection = "profile" | "providers" | "gate" | "workspace" | "team" | "data"

export interface WorkspaceLocation {
	view: WorkspaceView
	settingsSection?: WorkspaceSettingsSection
}

const VIEW_PATHS: Record<WorkspaceView, string> = {
	stream: "/workspace/live-agent-stream",
	inbound: "/workspace/data-sources",
	vault: "/workspace/raw-data-vault",
	summary: "/workspace/corridor-summary",
	settings: "/workspace/settings/providers",
}

const SETTINGS_PATHS: Record<WorkspaceSettingsSection, string> = {
	profile: "/workspace/settings/profile",
	providers: "/workspace/settings/providers",
	gate: "/workspace/settings/approval-gates",
	workspace: "/workspace/settings/workspace",
	team: "/workspace/settings/team",
	data: "/workspace/settings/data-retention",
}

const PATH_LOCATIONS: Record<string, WorkspaceLocation> = {
	"live-agent-stream": { view: "stream" },
	"data-sources": { view: "inbound" },
	"raw-data-vault": { view: "vault" },
	"corridor-summary": { view: "summary" },
	"settings/profile": { view: "settings", settingsSection: "profile" },
	"settings/providers": { view: "settings", settingsSection: "providers" },
	"settings/approval-gates": { view: "settings", settingsSection: "gate" },
	"settings/workspace": { view: "settings", settingsSection: "workspace" },
	"settings/team": { view: "settings", settingsSection: "team" },
	"settings/data-retention": { view: "settings", settingsSection: "data" },
}

export function workspacePath(location: WorkspaceLocation): string {
	if (location.view === "settings") {
		return SETTINGS_PATHS[location.settingsSection ?? "providers"]
	}
	return VIEW_PATHS[location.view]
}

export function workspaceLocationFromPath(pathname: string): WorkspaceLocation | null {
	const prefix = "/workspace/"
	if (!pathname.startsWith(prefix)) return null
	const key = pathname.slice(prefix.length).replace(/\/+$/, "")
	return PATH_LOCATIONS[key] ?? null
}

export function workspaceLocationFromSegments(segments: string[] | undefined): WorkspaceLocation | null {
	return PATH_LOCATIONS[(segments ?? []).join("/")] ?? null
}
