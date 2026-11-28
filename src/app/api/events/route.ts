import type { TrajectoryEvent } from "@/core/types"
import { DEFAULT_WORKSPACE_ID, getCorridorDb } from "@/core/db/database"
import { authorizeCorridorRequest, isCurrentCorridorViewerSession } from "@/core/security/authorization"
import { initCorridorOrchestrator } from "@/runtime/orchestrator"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
	const denied = await authorizeCorridorRequest(request, "viewer")
	if (denied) return denied
	const orchestrator = initCorridorOrchestrator()
	const encoder = new TextEncoder()

	let cleanup: (() => void) | null = null
	let streamClosed = false
	let checkingAuthorization = false
	const lastEventId = Number(request.headers.get("last-event-id") || new URL(request.url).searchParams.get("after") || "0")
	const cursor = Number.isSafeInteger(lastEventId) && lastEventId > 0 ? lastEventId : 0
	let lastSentSequence = cursor

	const stream = new ReadableStream<Uint8Array>({
		async start(controller) {
			const writeJson = (obj: unknown) => {
				try {
					const sequence = (obj as { event?: TrajectoryEvent }).event?.sequence
					controller.enqueue(encoder.encode(`${sequence ? `id: ${sequence}\n` : ""}data: ${JSON.stringify(obj)}\n\n`))
				} catch {
					cleanup?.()
				}
			}

			writeJson({
				snapshot: {
					queueStats: orchestrator.state.queueStats,
					provider: orchestrator.router.getPublicStatus(),
					breakpointMode: orchestrator.state.breakpointMode,
					pendingApprovals: getCorridorDb().listPendingApprovals(DEFAULT_WORKSPACE_ID),
				},
			})

			const listener = (evt: TrajectoryEvent) => {
				if (evt.sequence && evt.sequence <= lastSentSequence) return
				writeJson({ event: evt, queueStats: orchestrator.state.queueStats })
				if (evt.sequence) lastSentSequence = evt.sequence
			}

			orchestrator.state.subscribers.add(listener)
			let backlog: TrajectoryEvent[]
			do {
				backlog = getCorridorDb().listTrajectoryEventsAfter(DEFAULT_WORKSPACE_ID, lastSentSequence, 5000)
				for (const event of backlog) {
					if (!event.sequence || event.sequence <= lastSentSequence) continue
					writeJson({ event, queueStats: orchestrator.state.queueStats })
					lastSentSequence = event.sequence
				}
			} while (backlog.length === 5000)
			const replayPoll = setInterval(() => {
				for (const event of getCorridorDb().listTrajectoryEventsAfter(DEFAULT_WORKSPACE_ID, lastSentSequence, 1000)) {
					if (!event.sequence || event.sequence <= lastSentSequence) continue
					writeJson({ event, queueStats: orchestrator.state.queueStats })
					lastSentSequence = event.sequence
				}
			}, 500)
			const heartbeat = setInterval(() => {
				if (streamClosed || checkingAuthorization) return
				checkingAuthorization = true
				void isCurrentCorridorViewerSession(request).then((authorized) => {
					if (!authorized) {
						streamClosed = true
						cleanup?.()
						try {
							controller.close()
						} catch {
							// The client may have closed the stream while authorization was checked.
						}
						return
					}
					try {
						controller.enqueue(encoder.encode(`: keepalive\n\n`))
					} catch {
						streamClosed = true
						cleanup?.()
					}
				}).finally(() => {
					checkingAuthorization = false
				})
			}, 15_000)

			cleanup = () => {
				clearInterval(heartbeat)
				clearInterval(replayPoll)
				orchestrator.state.subscribers.delete(listener)
			}

			request.signal.addEventListener("abort", () => {
				streamClosed = true
				cleanup?.()
				try {
					controller.close()
				} catch {
					// ignore
				}
			})
		},
		cancel() {
			cleanup?.()
		},
	})

	return new Response(stream, {
		headers: {
			"Content-Type": "text/event-stream; charset=utf-8",
			"Cache-Control": "no-cache, no-transform",
			Connection: "keep-alive",
		},
	})
}
