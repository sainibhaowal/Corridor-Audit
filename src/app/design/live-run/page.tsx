import type { Metadata } from "next"
import { LiveRunPreview } from "@/components/live-run-preview"

export const metadata: Metadata = {
	title: "Live run console · CorridorAudit design preview",
	description: "A realistic preview of the CorridorAudit live operations console.",
}

export default function LiveRunDesignPage() {
	return <LiveRunPreview />
}
