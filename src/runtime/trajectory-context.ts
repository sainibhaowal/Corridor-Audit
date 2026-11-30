import { AsyncLocalStorage } from "node:async_hooks"
import type { TrajectoryEvent } from "../core/types"

export interface AgentExecutionContext {
	caseId: string
	runId: string
	agentName: string
	role: TrajectoryEvent["role"]
	stage?: "planning" | "specialist" | "verification"
	parentCallId?: string
	stopRequested?: boolean
	toolCallCount?: number
	shouldStop?: () => boolean
	onProviderQueued?: () => void
	onProviderStarted?: () => void
	onProviderFailed?: (error: unknown) => void
}

const executionContext = new AsyncLocalStorage<AgentExecutionContext>()

export function withAgentExecutionContext<T>(context: AgentExecutionContext, work: () => T): T {
	return executionContext.run(context, work)
}

export function getAgentExecutionContext(): AgentExecutionContext | undefined {
	return executionContext.getStore()
}
