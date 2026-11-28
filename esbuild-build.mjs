import { build } from "esbuild"
import { copyFileSync, mkdirSync, existsSync, readdirSync, copyFileSync as fsCopyFileSync } from "fs"
import { resolve, dirname } from "path"
import { fileURLToPath } from "url"

const __dirname = dirname(fileURLToPath(import.meta.url))

async function buildCLI() {
	// Ensure dist directory exists
	const distDir = resolve(__dirname, "dist")
	if (!existsSync(distDir)) mkdirSync(distDir, { recursive: true })

	// Build CLI with esbuild
	await build({
		entryPoints: [resolve(__dirname, "src/cli.ts")],
		bundle: true,
		platform: "node",
		target: "node22",
		format: "esm",
		outfile: resolve(__dirname, "dist/cli.js"),
		external: [
			"next",
			"react",
			"react-dom",
			"lucide-react",
			"@mozaik-ai/core",
			"tesseract.js",
			"tailwind-merge",
			"clsx",
			"class-variance-authority",
			"dotenv",
		],
		banner: {
			js: 'import "dotenv/config"',
		},
		sourcemap: true,
	})

	// Copy fallback rates
	copyFileSync(
		resolve(__dirname, "data/fallback-rates.json"),
		resolve(__dirname, "dist/fallback-rates.json")
	)

	// Copy dataset
	const datasetSrc = resolve(__dirname, "dataset")
	const datasetDst = resolve(__dirname, "dist/dataset")
	if (existsSync(datasetSrc)) {
		copyDir(datasetSrc, datasetDst)
	}

	// Copy public assets
	const publicSrc = resolve(__dirname, "public")
	const publicDst = resolve(__dirname, "dist/public")
	if (existsSync(publicSrc)) {
		copyDir(publicSrc, publicDst)
	}

	// Copy scripts
	const scriptsSrc = resolve(__dirname, "scripts")
	const scriptsDst = resolve(__dirname, "dist/scripts")
	if (existsSync(scriptsSrc)) {
		copyDir(scriptsSrc, scriptsDst)
	}

	console.log("✅ CLI build complete: dist/cli.js")
}

function copyDir(src, dst) {
	if (!existsSync(dst)) mkdirSync(dst, { recursive: true })
	for (const entry of readdirSync(src, { withFileTypes: true })) {
		const srcPath = resolve(src, entry.name)
		const dstPath = resolve(dst, entry.name)
		if (entry.isDirectory()) {
			copyDir(srcPath, dstPath)
		} else {
			fsCopyFileSync(srcPath, dstPath)
		}
	}
}

buildCLI().catch((err) => {
	console.error("Build failed:", err)
	process.exit(1)
})