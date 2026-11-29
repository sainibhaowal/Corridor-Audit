import { LoginShell } from "@/components/login-shell"

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
	const { error, next: requestedNext } = await searchParams
	const next = requestedNext?.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/workspace/live-agent-stream"
	const cognitoMode = process.env.CORRIDOR_AUTH_MODE === "cognito"

	return <LoginShell cognitoMode={cognitoMode} error={error} next={next} />
}
