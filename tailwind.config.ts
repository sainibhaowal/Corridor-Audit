import type { Config } from "tailwindcss"

const config: Config = {
	darkMode: ["class"],
	content: ["./src/app/**/*.{ts,tsx}", "./src/components/**/*.{ts,tsx}", "./src/web/**/*.{ts,tsx}"],
	theme: {
		extend: {
			colors: {
				border: "hsl(var(--border))",
				input: "hsl(var(--input))",
				ring: "hsl(var(--ring))",
				background: "hsl(var(--background))",
				foreground: "hsl(var(--foreground))",
				primary: {
					DEFAULT: "hsl(var(--primary))",
					foreground: "hsl(var(--primary-foreground))",
				},
				secondary: {
					DEFAULT: "hsl(var(--secondary))",
					foreground: "hsl(var(--secondary-foreground))",
				},
				destructive: {
					DEFAULT: "hsl(var(--destructive))",
					foreground: "hsl(var(--destructive-foreground))",
				},
				muted: {
					DEFAULT: "hsl(var(--muted))",
					foreground: "hsl(var(--muted-foreground))",
				},
				accent: {
					DEFAULT: "hsl(var(--accent))",
					foreground: "hsl(var(--accent-foreground))",
				},
				card: {
					DEFAULT: "hsl(var(--card))",
					foreground: "hsl(var(--card-foreground))",
				},
				lp: {
					bg: "var(--lp-bg)",
					elev: "var(--lp-elev)",
					panel: "var(--lp-panel)",
					solid: "var(--lp-solid)",
					inset: "var(--lp-inset)",
					ink: "var(--lp-ink)",
					soft: "var(--lp-soft)",
					muted: "var(--lp-muted)",
					faint: "var(--lp-faint)",
					line: "var(--lp-line)",
					"line-strong": "var(--lp-line-strong)",
					hover: "var(--lp-hover)",
					"hover-line": "var(--lp-hover-line)",
					glow: "var(--lp-glow)",
					accent: "var(--lp-accent)",
					"accent-soft": "var(--lp-accent-soft)",
					"accent-line": "var(--lp-accent-line)",
					cyan: "var(--lp-cyan)",
					"cyan-soft": "var(--lp-cyan-soft)",
					"cyan-line": "var(--lp-cyan-line)",
					violet: "var(--lp-violet)",
					"violet-soft": "var(--lp-violet-soft)",
					"violet-line": "var(--lp-violet-line)",
					amber: "var(--lp-amber)",
					"amber-soft": "var(--lp-amber-soft)",
					"amber-line": "var(--lp-amber-line)",
					rose: "var(--lp-rose)",
					"rose-soft": "var(--lp-rose-soft)",
					"rose-line": "var(--lp-rose-line)",
				},
			},
			borderRadius: {
				lg: "var(--radius)",
				md: "calc(var(--radius) - 2px)",
				sm: "calc(var(--radius) - 4px)",
			},
			fontFamily: {
				sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
				mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
			},
			backgroundImage: {
				"lp-grid":
					"linear-gradient(to right, var(--lp-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--lp-grid) 1px, transparent 1px)",
				"lp-noise":
					"url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")",
			},
			boxShadow: {
				"lp-card": "var(--lp-shadow)",
				"lp-glow": "0 0 70px -14px var(--lp-glow)",
			},
			keyframes: {
				"lp-marquee": {
					from: { transform: "translateX(0)" },
					to: { transform: "translateX(-50%)" },
				},
				"lp-orbit": {
					to: { transform: "rotate(360deg)" },
				},
				"lp-float": {
					"0%, 100%": { transform: "translateY(0)" },
					"50%": { transform: "translateY(-9px)" },
				},
				"lp-pulse": {
					"0%, 100%": { opacity: "1", transform: "scale(1)" },
					"50%": { opacity: "0.42", transform: "scale(0.88)" },
				},
				"lp-scan": {
					"0%": { transform: "translateY(-130%)" },
					"100%": { transform: "translateY(340%)" },
				},
				"lp-dash": {
					to: { strokeDashoffset: "-360" },
				},
				"lp-blink": {
					"0%, 45%": { opacity: "1" },
					"50%, 100%": { opacity: "0" },
				},
				"lp-shimmer": {
					"0%": { backgroundPosition: "200% 0" },
					"100%": { backgroundPosition: "-200% 0" },
				},
				"lp-rise": {
					from: { opacity: "0", transform: "translateY(12px)" },
					to: { opacity: "1", transform: "translateY(0)" },
				},
			},
			animation: {
				"lp-marquee": "lp-marquee 42s linear infinite",
				"lp-orbit": "lp-orbit 44s linear infinite",
				"lp-orbit-reverse": "lp-orbit 64s linear infinite reverse",
				"lp-float": "lp-float 7s ease-in-out infinite",
				"lp-pulse": "lp-pulse 2.8s ease-in-out infinite",
				"lp-scan": "lp-scan 6s linear infinite",
				"lp-dash": "lp-dash 14s linear infinite",
				"lp-blink": "lp-blink 1.1s steps(1, end) infinite",
				"lp-shimmer": "lp-shimmer 7s linear infinite",
				"lp-rise": "lp-rise 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
			},
		},
	},
	plugins: [],
}

export default config
