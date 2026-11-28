import type { TrajectoryEvent } from "@/core/types"

export const SPECIALIST_ROLE_LABELS = {
	terms: "Terms",
	fx: "FX",
	wire: "Wire",
	anomaly: "Anomaly",
} as const

export type SpecialistRole = keyof typeof SPECIALIST_ROLE_LABELS
export type SpecialistStatus = "Not selected" | "Queued" | "Running" | "Completed" | "Failed"

const AGENT_BY_ROLE: Record<SpecialistRole, string> = {
	terms: "TermsAgent",
	fx: "FxBenchmarkAgent",
	wire: "WireDetectiveAgent",
	anomaly: "DuplicateAnomalyAgent",
}

export function deriveSpecialistStatuses(events: TrajectoryEvent[]): Array<{ role: SpecialistRole; label: string; status: SpecialistStatus }> {
	const runId = [...events].reverse().find((event) => event.runId)?.runId
	const current = events.filter((event) => !runId || event.runId === runId)
	const delegation = [...current].reverse().find((event) => event.kind === "subagents.delegated")
	const selected = new Set(Array.isArray(delegation?.payload?.roles)
		? delegation.payload.roles.filter((role): role is string => typeof role === "string")
		: [])
	return (Object.keys(SPECIALIST_ROLE_LABELS) as SpecialistRole[]).map((role) => {
		const activity = current.filter((event) => event.role === role || event.agentName === AGENT_BY_ROLE[role])
		const last = activity.at(-1)
		let status: SpecialistStatus = "Not selected"
		if (selected.has(role)) {
			status = "Queued"
			if (last?.kind === "agent.started" || last?.kind === "agent.thinking" || last?.kind === "agent.stream" || last?.kind === "tool.started") status = "Running"
			if (last?.kind === "agent.completed") status = "Completed"
			if (last?.kind === "agent.failed") status = "Failed"
		}
		return { role, label: SPECIALIST_ROLE_LABELS[role], status }
	})
}

export function publicConversationEvents(events: TrajectoryEvent[]): TrajectoryEvent[] {
	return events.filter((event) => event.kind !== "agent.reasoning" && event.kind !== "phase.changed")
}
