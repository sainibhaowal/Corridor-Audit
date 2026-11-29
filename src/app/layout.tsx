import type { Metadata } from "next"
import { Inter, JetBrains_Mono } from "next/font/google"
import { cookies } from "next/headers"
import Script from "next/script"
import type { ReactNode } from "react"
import { TooltipLayer } from "@/components/tooltip-layer"
import { RouteTransition } from "@/components/route-transition"
import "./globals.css"

const inter = Inter({
	subsets: ["latin"],
	variable: "--font-sans",
	display: "swap",
})

const jetbrainsMono = JetBrains_Mono({
	subsets: ["latin"],
	variable: "--font-mono",
	display: "swap",
})

export const metadata: Metadata = {
	title: "CorridorAudit - Concurrent Mozaik Settlement Forensics",
	description:
		"Cross-border settlement, FX spread & hidden-fee forensics powered by concurrent Mozaik agents.",
	icons: {
		icon: "/favicon.svg",
	},
}

export default async function RootLayout({ children }: { children: ReactNode }) {
	const savedTheme = (await cookies()).get("corridor-theme")?.value
	const initialTheme = savedTheme === "light" ? "light" : "dark"

	return (
		<html
			lang="en"
			data-theme={initialTheme}
			className={`${inter.variable} ${jetbrainsMono.variable} ${initialTheme === "dark" ? "dark" : ""}`}
			suppressHydrationWarning
		>
			<head>
				<Script id="corridor-theme-init" strategy="beforeInteractive">
					{`try { const cookieTheme = document.cookie.match(/(?:^|;\\s*)corridor-theme=(light|dark)(?:;|$)/)?.[1]; const theme = cookieTheme || localStorage.getItem("corridor-theme") || localStorage.getItem("landing-theme") || document.documentElement.dataset.theme || "dark"; const normalized = theme === "light" ? "light" : "dark"; document.documentElement.dataset.theme = normalized; document.documentElement.classList.toggle("dark", normalized === "dark"); if (!cookieTheme) document.cookie = "corridor-theme=" + normalized + "; Path=/; Max-Age=31536000; SameSite=Lax" } catch { document.documentElement.dataset.theme = document.documentElement.dataset.theme || "dark"; document.documentElement.classList.toggle("dark", document.documentElement.dataset.theme === "dark") }`}
				</Script>
			</head>
			<body className="font-sans bg-[#080d12] text-[#e3edef]">
				<TooltipLayer />
				<RouteTransition>{children}</RouteTransition>
			</body>
		</html>
	)
}
