import type { Metadata } from "next"
import LandingPage from "@/web/LandingPage"

export const metadata: Metadata = {
	title: "CorridorAudit — Settlement Forensics Platform",
	description: "Explore CorridorAudit, then sign in to inspect live settlement audit runs, source data, and corridor results.",
}

export default function HomePage() {
	return <LandingPage />
}
