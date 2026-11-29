import type { Metadata } from "next"
import { Inter, JetBrains_Mono } from "next/font/google"
import Script from "next/script"
import type { ReactNode } from "react"
import { TooltipLayer } from "@/components/tooltip-layer"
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

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
			<head>
				<Script id="corridor-theme-init" strategy="beforeInteractive">
					{`try { const theme = localStorage.getItem("landing-theme") || localStorage.getItem("corridor-theme") || "dark"; document.documentElement.dataset.theme = theme; document.documentElement.classList.toggle("dark", theme === "dark") } catch { document.documentElement.dataset.theme = "dark"; document.documentElement.classList.add("dark") }`}
				</Script>
			</head>
			<body className="font-sans bg-[#080d12] text-[#e3edef]">
				<TooltipLayer />
				{children}
			</body>
		</html>
	)
}
