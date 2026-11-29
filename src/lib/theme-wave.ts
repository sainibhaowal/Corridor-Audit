export function applyThemeWithWave(root: HTMLElement, applyTheme: () => void) {
	applyTheme()

	// Put the effect in the body so it paints above page-level stacking contexts.
	document.querySelectorAll(".theme-wave-overlay").forEach((wave) => wave.remove())

	const originX = Number.parseFloat(root.style.getPropertyValue("--theme-origin-x")) || window.innerWidth / 2
	const originY = Number.parseFloat(root.style.getPropertyValue("--theme-origin-y")) || window.innerHeight / 2
	const reach = Math.ceil(Math.hypot(
		Math.max(originX, window.innerWidth - originX),
		Math.max(originY, window.innerHeight - originY),
	) * 1.15)
	const rgb = root.dataset.theme === "dark" ? "45, 212, 191" : "14, 116, 144"

	const wash = document.createElement("span")
	wash.className = "theme-wave-overlay"
	wash.setAttribute("aria-hidden", "true")
	Object.assign(wash.style, {
		position: "fixed",
		inset: "0",
		zIndex: "2147483647",
		pointerEvents: "none",
		background: `radial-gradient(circle at ${originX}px ${originY}px, rgba(${rgb}, 0.3), rgba(${rgb}, 0.14) 55%, transparent 78%)`,
	})
	document.body.append(wash)
	const reveal = wash.animate(
		[
			{ clipPath: `circle(0px at ${originX}px ${originY}px)`, opacity: 1 },
			{ clipPath: `circle(${reach}px at ${originX}px ${originY}px)`, opacity: 0 },
		],
		{ duration: 1050, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" },
	)
	reveal.onfinish = () => wash.remove()

	// A crisp leading ring makes the motion legible even on very pale screens.
	const ring = document.createElement("span")
	ring.className = "theme-wave-overlay"
	ring.setAttribute("aria-hidden", "true")
	Object.assign(ring.style, {
		position: "fixed",
		left: `${originX}px`,
		top: `${originY}px`,
		width: "28px",
		height: "28px",
		borderRadius: "50%",
		background: `radial-gradient(circle, transparent 40%, rgba(${rgb}, 0.72) 46%, rgba(${rgb}, 0.34) 52%, transparent 60%)`,
		zIndex: "2147483647",
		pointerEvents: "none",
	})
	document.body.append(ring)
	const ripple = ring.animate(
		[
			{ transform: "translate(-50%, -50%) scale(0.1)", opacity: 1 },
			{ transform: "translate(-50%, -50%) scale(220)", opacity: 0 },
		],
		{ duration: 1050, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" },
	)
	ripple.onfinish = () => ring.remove()
}
