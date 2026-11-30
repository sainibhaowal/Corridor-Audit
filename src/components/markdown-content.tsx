"use client"

import React from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import { cn } from "@/lib/utils"

const components: Components = {
	h1: ({ children }) => <h1 className="mb-3 mt-4 text-base font-bold text-[#e3edef] first:mt-0">{children}</h1>,
	h2: ({ children }) => <h2 className="mb-2 mt-4 border-b border-[#1c2a33] pb-1 text-sm font-bold text-[#e3edef] first:mt-0">{children}</h2>,
	h3: ({ children }) => <h3 className="mb-1.5 mt-3 text-xs font-bold uppercase tracking-wide text-[#75e4c7]">{children}</h3>,
	h4: ({ children }) => <h4 className="mb-1 mt-2 text-xs font-semibold text-[#e3edef]">{children}</h4>,
	p: ({ children }) => <p className="mb-2 whitespace-pre-wrap break-words leading-6 last:mb-0">{children}</p>,
	strong: ({ children }) => <strong className="font-bold text-[#e3edef]">{children}</strong>,
	em: ({ children }) => <em className="italic text-[#c7d3d6]">{children}</em>,
	del: ({ children }) => <del className="text-[#81949a]">{children}</del>,
	ul: ({ children }) => <ul className="mb-2 ml-5 list-disc space-y-1 last:mb-0">{children}</ul>,
	ol: ({ children }) => <ol className="mb-2 ml-5 list-decimal space-y-1 last:mb-0">{children}</ol>,
	li: ({ children }) => <li className="pl-1 leading-5 marker:text-[#62e1c3]">{children}</li>,
	blockquote: ({ children }) => <blockquote className="my-3 border-l-2 border-[#62e1c3] pl-3 text-[#a4b4b8]">{children}</blockquote>,
	hr: () => <hr className="my-3 border-[#1c2a33]" />,
	table: ({ children }) => (
		<div className="my-3 max-w-full overflow-x-auto rounded-lg border border-[#1c2a33]">
			<table className="w-full min-w-[420px] border-collapse text-left text-[11px]">{children}</table>
		</div>
	),
	thead: ({ children }) => <thead className="bg-[#101820] text-[#75e4c7]">{children}</thead>,
	tbody: ({ children }) => <tbody className="divide-y divide-[#1c2a33]">{children}</tbody>,
	tr: ({ children }) => <tr className="markdown-content-table-row">{children}</tr>,
	th: ({ children, ...props }) => <th {...props} className="whitespace-nowrap border-b border-[#1c2a33] px-3 py-2 text-left font-semibold">{children}</th>,
	td: ({ children, ...props }) => <td {...props} className="max-w-[360px] px-3 py-2 align-top leading-5">{children}</td>,
	pre: ({ children }) => <pre className="my-3 max-w-full overflow-x-auto rounded-lg border border-[#1c2a33] bg-[#080d12] p-3 text-[11px] leading-5">{children}</pre>,
	code: ({ className, children }) => {
		const block = Boolean(className?.includes("language-"))
		return <code className={cn(block ? "font-mono" : "rounded bg-[#101820] px-1 py-0.5 font-mono text-[0.92em] text-[#75e4c7]", className)}>{children}</code>
	},
	a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer" className="text-[#62e1c3] underline decoration-[#62e1c3]/40 underline-offset-2 hover:text-[#a1f2dd]">{children}</a>,
}

const terminalComponents: Components = {
	...components,
	table: ({ children }) => (
		<div className="my-2 max-w-full overflow-x-auto border-y border-[#1c2a33]">
			<table className="w-full min-w-[420px] border-collapse text-left font-mono text-[11px]">{children}</table>
		</div>
	),
	thead: ({ children }) => <thead className="text-[#69d7ba]">{children}</thead>,
	tbody: ({ children }) => <tbody>{children}</tbody>,
	tr: ({ children }) => <tr className="border-b border-[#1c2a33] last:border-b-0">{children}</tr>,
	th: ({ children, ...props }) => <th {...props} className="whitespace-nowrap border-b border-[#62e1c3]/40 px-2.5 py-1.5 text-left font-semibold">{children}</th>,
	td: ({ children, ...props }) => <td {...props} className="px-2.5 py-1.5 align-top leading-5">{children}</td>,
}

const compactComponents: Components = {
	...components,
	h1: ({ children }) => <span className="font-semibold text-[var(--console-ink)]">{children} </span>,
	h2: ({ children }) => <span className="font-semibold text-[var(--console-ink)]">{children} </span>,
	h3: ({ children }) => <span className="font-semibold text-[var(--console-ink)]">{children} </span>,
	h4: ({ children }) => <span className="font-semibold text-[var(--console-ink)]">{children} </span>,
	p: ({ children }) => <span className="mr-1.5 inline leading-snug last:mr-0">{children}</span>,
	strong: ({ children }) => <strong className="font-semibold text-[var(--console-ink)]">{children}</strong>,
	ul: ({ children }) => <span className="inline space-x-1">{children}</span>,
	ol: ({ children }) => <span className="inline space-x-1">{children}</span>,
	li: ({ children }) => <span className="mr-2 inline before:mr-1 before:text-[#62e1c3] before:content-['·']">{children}</span>,
	blockquote: ({ children }) => <span className="italic text-[var(--console-muted)]">{children}</span>,
	code: ({ children }) => (
		<code className="rounded bg-[#101820] px-1 py-0.5 font-mono text-[0.9em] text-[#75e4c7]">{children}</code>
	),
}

export function normalizeStreamingMarkdown(raw: string): string {
	let out = raw
	const backticks = (out.match(/`/g) ?? []).length
	if (backticks % 2 === 1) out += "`"
	const boldMarkers = (out.match(/\*\*/g) ?? []).length
	if (boldMarkers % 2 === 1) out += "**"
	const underscoreBold = (out.match(/__/g) ?? []).length
	if (underscoreBold % 2 === 1) out += "__"
	return out
}

export function MarkdownContent({
	markdown,
	className,
	variant = "default",
}: {
	markdown: string
	className?: string
	variant?: "default" | "terminal" | "compact"
}) {
	const safeMarkdown = variant === "compact" ? normalizeStreamingMarkdown(markdown) : markdown
	const selected =
		variant === "terminal"
			? terminalComponents
			: variant === "compact"
				? compactComponents
				: components
	return (
		<div className={cn("min-w-0 break-words text-[12px] text-[#c7d3d6]", className)}>
			<ReactMarkdown remarkPlugins={[remarkGfm]} components={selected}>
				{safeMarkdown}
			</ReactMarkdown>
		</div>
	)
}
