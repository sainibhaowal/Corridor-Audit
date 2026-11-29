import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { LoginShell } from "@/components/login-shell"
import { getCorridorDb } from "@/core/db/database"
import { authEnabled, verifyCorridorSession } from "@/core/security/auth"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
	const { error, next: requestedNext } = await searchParams
	const cookieStore = await cookies()
	const savedTheme = cookieStore.get("corridor-theme")?.value
	const initialTheme = savedTheme === "light" ? "light" : "dark"
	const next = requestedNext?.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.startsWith("/login")
		? requestedNext
		: "/workspace/live-agent-stream"
	const cognitoMode = process.env.CORRIDOR_AUTH_MODE === "cognito"

	if (!error) {
		let alreadyAuthenticated = false

		if (authEnabled()) {
			const token = cookieStore.get("ca_session")?.value
			if (token) {
				try {
					const session = await verifyCorridorSession(token)
					const db = getCorridorDb()
					const member = db.getTeamMemberByIdentitySub(session.workspaceId, session.sub)
					alreadyAuthenticated = Boolean(
						member && member.role === session.role && db.isAuthSessionActive(session.sessionId, session.sub),
					)
				} catch {
					alreadyAuthenticated = false
				}
			}
		} else {
			const localUserId = cookieStore.get("ca_local_user")?.value
			if (localUserId) {
				try {
					alreadyAuthenticated = Boolean(getCorridorDb().getLocalUserById(localUserId))
				} catch {
					alreadyAuthenticated = false
				}
			}
		}

		if (alreadyAuthenticated) redirect(next)
	}

	return <LoginShell cognitoMode={cognitoMode} error={error} initialTheme={initialTheme} next={next} />
}
