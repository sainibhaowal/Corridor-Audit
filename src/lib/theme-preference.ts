export type ThemePreference = "dark" | "light"

/** Persist one canonical theme value for both server rendering and client UI. */
export function persistThemePreference(theme: ThemePreference) {
	try {
		localStorage.setItem("corridor-theme", theme)
		// Keep this legacy landing key in sync while existing clients migrate.
		localStorage.setItem("landing-theme", theme)
	} catch {
		// The cookie still lets the server render the selected theme.
	}

	try {
		document.cookie = `corridor-theme=${theme}; Path=/; Max-Age=31536000; SameSite=Lax`
	} catch {
		// Theme remains usable for the current page if cookies are unavailable.
	}
}
