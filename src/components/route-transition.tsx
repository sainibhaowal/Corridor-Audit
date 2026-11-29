"use client"

import type { ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { usePathname } from "next/navigation"
import { workspaceLocationFromPath } from "@/components/workspace-routes"

export function RouteTransition({ children }: { children: ReactNode }) {
	const pathname = usePathname()
	const reduceMotion = useReducedMotion()
	const isWorkspaceRoute = workspaceLocationFromPath(pathname) !== null

	return (
		<div className="grid min-h-screen w-full min-w-0 grid-cols-1">
			{isWorkspaceRoute ? (
				/* Keep the persistent workspace layout mounted across its internal routes. */
				<div className="min-h-screen w-full min-w-0" style={{ gridArea: "1 / 1 / 2 / 2" }}>
					{children}
				</div>
			) : (
				/* Keep server-rendered routes visible before Framer Motion hydrates. */
				<AnimatePresence mode="sync" initial={false}>
					<motion.div
						key={pathname}
						initial={reduceMotion ? false : { opacity: 0, x: 10 }}
						animate={{ opacity: 1, x: 0 }}
						exit={reduceMotion ? undefined : { opacity: 0, x: -8 }}
						transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
						className="min-h-screen w-full min-w-0"
						style={{ gridArea: "1 / 1 / 2 / 2" }}
					>
						{children}
					</motion.div>
				</AnimatePresence>
			)}
		</div>
	)
}
