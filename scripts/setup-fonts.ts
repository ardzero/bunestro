/// <reference types="bun" />
/**
 * Scan local font files in src/assets/fonts/ and configure Astro's Fonts API
 * (astro.config.mjs), <Font /> preloads (src/layouts/Layout.astro), and
 * Tailwind v4 --font-* tokens (src/styles/global.css).
 *
 * Usage: bun run setup:fonts
 */
import * as p from "@clack/prompts";
import { fontace } from "fontace";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join, posix, relative, sep } from "node:path";
import color from "picocolors";

const ROOT = join(import.meta.dirname, "..");
const FONTS_DIR = join(ROOT, "src", "assets", "fonts");
const ASTRO_CONFIG_PATH = join(ROOT, "astro.config.mjs");
const LAYOUT_PATH = join(ROOT, "src", "layouts", "Layout.astro");
const GLOBAL_CSS_PATH = join(ROOT, "src", "styles", "global.css");

const ASTRO_CONFIG_MARKER_RE = /\/\/ bunestro:fonts:start[\s\S]*?\/\/ bunestro:fonts:end/;
const LAYOUT_MARKER_RE = /<!-- bunestro:fonts:start -->[\s\S]*?<!-- bunestro:fonts:end -->/;

const SUPPORTED_EXTENSIONS = new Set([".woff2", ".woff", ".otf", ".ttf", ".eot"]);
const FORMAT_PRIORITY: Record<string, number> = {
	".woff2": 0,
	".woff": 1,
	".otf": 2,
	".ttf": 3,
	".eot": 4,
};

const STYLE_PRIORITY: Record<FontStyle, number> = {
	normal: 0,
	italic: 1,
	oblique: 2,
};

const WEIGHT_KEYWORDS: [RegExp, string][] = [
	[/(?:^|[-_\s])(thin|hairline)(?:$|[-_\s])/i, "100"],
	[/(?:^|[-_\s])(extralight|extra[-_\s]light|ultralight|ultra[-_\s]light)(?:$|[-_\s])/i, "200"],
	[/(?:^|[-_\s])(light)(?:$|[-_\s])/i, "300"],
	[/(?:^|[-_\s])(regular|normal|book|roman)(?:$|[-_\s])/i, "400"],
	[/(?:^|[-_\s])(medium)(?:$|[-_\s])/i, "500"],
	[/(?:^|[-_\s])(semibold|semi[-_\s]bold|demibold|demi[-_\s]bold)(?:$|[-_\s])/i, "600"],
	[/(?:^|[-_\s])(extrabold|extra[-_\s]bold|ultrabold|ultra[-_\s]bold)(?:$|[-_\s])/i, "800"],
	[/(?:^|[-_\s])(bold)(?:$|[-_\s])/i, "700"],
	[/(?:^|[-_\s])(black|heavy)(?:$|[-_\s])/i, "900"],
];

const STANDARD_SLOTS = [
	{ slot: "sans", label: "font-sans", hint: "Body & default text" },
	{ slot: "heading", label: "font-heading", hint: "Headings" },
	{ slot: "serif", label: "font-serif", hint: "Serif text" },
	{ slot: "mono", label: "font-mono", hint: "Monospace & code" },
] as const;

type FontStyle = "normal" | "italic" | "oblique";

type FontVariant = {
	weight: string;
	style: FontStyle;
	isVariable: boolean;
	src: string[];
	unicodeRange?: string[];
};

type ScannedFontFamily = {
	name: string;
	slug: string;
	variants: FontVariant[];
	fileCount: number;
	isVariable: boolean;
};

type ExistingFontEntry = {
	name: string;
	slug: string;
	cssVariable: string;
	isLocal: boolean;
	rawBlock: string;
};

const handleCancel = <T>(value: T): Exclude<T, symbol> => {
	if (p.isCancel(value)) {
		p.cancel("Font setup cancelled.");
		process.exit(0);
	}
	return value as Exclude<T, symbol>;
};

const slugify = (value: string): string =>
	value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");

const normalizeClassName = (raw: string): string =>
	slugify(
		raw
			.trim()
			.replace(/^--font-/, "")
			.replace(/^font-/, ""),
	);

const cleanFamilyName = (raw: string): string => {
	const trimmed = raw.trim().replace(/\s+/g, " ");
	const stripped = trimmed
		.replace(
			/\s+(?:Variable|Thin|Hairline|Extra\s*Light|Ultra\s*Light|Light|Regular|Normal|Book|Medium|Semi\s*Bold|Demi\s*Bold|Extra\s*Bold|Ultra\s*Bold|Bold|Black|Heavy|Italic|Oblique)+$/i,
			"",
		)
		.trim();
	return stripped || trimmed;
};

const normalizeStyle = (raw: string | undefined): FontStyle => {
	if (!raw) return "normal";
	const lower = raw.toLowerCase();
	if (lower.startsWith("italic")) return "italic";
	if (lower.startsWith("oblique")) return "oblique";
	return "normal";
};

const inferWeightFromFilename = (fileName: string): string => {
	if (/variable|vf(?:[-_.]|$)/i.test(fileName)) return "100 900";
	const numericMatch = fileName.match(/(?:^|[-_\s])([1-9]00)(?:$|[-_\s.])/);
	if (numericMatch?.[1]) return numericMatch[1];
	for (const [pattern, weight] of WEIGHT_KEYWORDS) {
		if (pattern.test(fileName)) return weight;
	}
	return "400";
};

const inferStyleFromFilename = (fileName: string): FontStyle => {
	if (/italic|ital(?:[-_.]|$)/i.test(fileName)) return "italic";
	if (/oblique/i.test(fileName)) return "oblique";
	return "normal";
};

const inferFamilyFromPath = (relPathFromFontsDir: string): string => {
	const parts = relPathFromFontsDir.split(sep);
	const rawName =
		parts.length > 1 ? parts[0] : basename(relPathFromFontsDir, extname(relPathFromFontsDir));
	const spaced = rawName
		.replace(/([a-z])([A-Z])/g, "$1 $2")
		.replace(/[-_]+/g, " ")
		.trim();
	return cleanFamilyName(spaced) || "Custom Font";
};

const normalizeWeight = (raw: string | undefined, fileName: string): string => {
	if (!raw || raw === "auto") return inferWeightFromFilename(fileName);
	if (raw === "normal") return "400";
	if (raw === "bold") return "700";
	return raw.trim();
};

const collectFontPaths = (dir: string): string[] => {
	if (!existsSync(dir)) return [];

	const results: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name.startsWith(".")) continue;
		const fullPath = join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...collectFontPaths(fullPath));
			continue;
		}
		const ext = extname(entry.name).toLowerCase();
		if (SUPPORTED_EXTENSIONS.has(ext)) {
			results.push(fullPath);
		}
	}
	return results;
};

const scanFontFamilies = (): ScannedFontFamily[] => {
	const fontPaths = collectFontPaths(FONTS_DIR);
	if (fontPaths.length === 0) return [];

	type FamilyAccumulator = {
		name: string;
		slug: string;
		variants: Map<string, FontVariant>;
		fileCount: number;
	};

	const families = new Map<string, FamilyAccumulator>();

	for (const absPath of fontPaths) {
		const relFromFonts = relative(FONTS_DIR, absPath);
		const fileName = basename(absPath, extname(absPath));
		const relFromRoot = `./${relative(ROOT, absPath).split(sep).join(posix.sep)}`;

		let familyName: string;
		let weight: string;
		let style: FontStyle;
		let isVariable = false;
		let unicodeRangeKey = "";
		let unicodeRange: string[] | undefined;

		try {
			const metadata = fontace(readFileSync(absPath));
			familyName = cleanFamilyName(metadata.family) || inferFamilyFromPath(relFromFonts);
			weight = normalizeWeight(metadata.weight, fileName);
			style = normalizeStyle(metadata.style);
			isVariable = metadata.isVariable || weight.includes(" ");
			unicodeRangeKey = metadata.unicodeRange;
			unicodeRange = metadata.unicodeRangeArray;
		} catch {
			familyName = inferFamilyFromPath(relFromFonts);
			weight = inferWeightFromFilename(fileName);
			style = inferStyleFromFilename(fileName);
			isVariable = weight.includes(" ");
		}

		const slug = slugify(familyName) || "custom-font";
		let family = families.get(slug);
		if (!family) {
			family = { name: familyName, slug, variants: new Map(), fileCount: 0 };
			families.set(slug, family);
		}

		family.fileCount += 1;
		// Include unicodeRange so separate subsets (e.g. latin + latin-ext) stay separate @font-face rules,
		// while multiple formats of the same subset (woff2 + woff) still merge into one variant's src list.
		const variantKey = `${weight}|${style}|${unicodeRangeKey}`;
		const existingVariant = family.variants.get(variantKey);
		if (existingVariant) {
			if (!existingVariant.src.includes(relFromRoot)) {
				existingVariant.src.push(relFromRoot);
			}
			existingVariant.isVariable = existingVariant.isVariable || isVariable;
		} else {
			family.variants.set(variantKey, {
				weight,
				style,
				isVariable,
				src: [relFromRoot],
				unicodeRange,
			});
		}
	}

	return Array.from(families.values())
		.map((family) => {
			const subsetCounts = new Map<string, number>();
			for (const variant of family.variants.values()) {
				const baseKey = `${variant.weight}|${variant.style}`;
				subsetCounts.set(baseKey, (subsetCounts.get(baseKey) ?? 0) + 1);
			}

			const variants = Array.from(family.variants.values())
				.map((variant) => {
					const hasMultipleSubsets =
						(subsetCounts.get(`${variant.weight}|${variant.style}`) ?? 0) > 1;
					return {
						weight: variant.weight,
						style: variant.style,
						isVariable: variant.isVariable,
						src: variant.src.toSorted((a, b) => {
							const prioA = FORMAT_PRIORITY[extname(a).toLowerCase()] ?? 99;
							const prioB = FORMAT_PRIORITY[extname(b).toLowerCase()] ?? 99;
							return prioA - prioB || a.localeCompare(b);
						}),
						unicodeRange: hasMultipleSubsets ? variant.unicodeRange : undefined,
					};
				})
				.toSorted((a, b) => {
					const styleDiff = STYLE_PRIORITY[a.style] - STYLE_PRIORITY[b.style];
					if (styleDiff !== 0) return styleDiff;
					const weightDiff = Number.parseInt(a.weight, 10) - Number.parseInt(b.weight, 10);
					if (weightDiff !== 0) return weightDiff;
					return (a.src[0] ?? "").localeCompare(b.src[0] ?? "");
				});

			return {
				name: family.name,
				slug: family.slug,
				variants,
				fileCount: family.fileCount,
				isVariable: variants.some((variant) => variant.isVariable),
			};
		})
		.toSorted((a, b) => a.name.localeCompare(b.name));
};

/**
 * Extract top-level `{ ... }` object literals from the fonts marker section
 * while respecting strings and comments so nested `options.variants` stay intact.
 */
const extractTopLevelObjectBlocks = (section: string): string[] => {
	const blocks: string[] = [];
	let depth = 0;
	let start = -1;
	let quote: string | null = null;
	let inLineComment = false;
	let inBlockComment = false;

	for (let i = 0; i < section.length; i += 1) {
		const ch = section[i];
		const next = section[i + 1];

		if (inLineComment) {
			if (ch === "\n") inLineComment = false;
			continue;
		}
		if (inBlockComment) {
			if (ch === "*" && next === "/") {
				inBlockComment = false;
				i += 1;
			}
			continue;
		}
		if (quote) {
			if (ch === "\\") {
				i += 1;
				continue;
			}
			if (ch === quote) quote = null;
			continue;
		}

		if (ch === "/" && next === "/") {
			inLineComment = true;
			i += 1;
			continue;
		}
		if (ch === "/" && next === "*") {
			inBlockComment = true;
			i += 1;
			continue;
		}
		if (ch === '"' || ch === "'" || ch === "`") {
			quote = ch;
			continue;
		}

		if (ch === "{") {
			if (depth === 0) start = i;
			depth += 1;
		} else if (ch === "}") {
			depth -= 1;
			if (depth === 0 && start !== -1) {
				blocks.push(section.slice(start, i + 1));
				start = -1;
			}
		}
	}

	return blocks;
};

const parseExistingFonts = (astroConfig: string): ExistingFontEntry[] => {
	const markerMatch = astroConfig.match(ASTRO_CONFIG_MARKER_RE);
	if (!markerMatch) return [];

	const inner = markerMatch[0]
		.replace(/^\/\/ bunestro:fonts:start/, "")
		.replace(/\/\/ bunestro:fonts:end$/, "");

	const entries: ExistingFontEntry[] = [];
	for (const block of extractTopLevelObjectBlocks(inner)) {
		const nameMatch = block.match(/\bname\s*:\s*["']([^"']+)["']/);
		const cssVarMatch = block.match(/\bcssVariable\s*:\s*["']([^"']+)["']/);
		if (!nameMatch?.[1] || !cssVarMatch?.[1]) continue;

		entries.push({
			name: nameMatch[1],
			slug: slugify(nameMatch[1]),
			cssVariable: cssVarMatch[1],
			isLocal: /fontProviders\.local\s*\(/.test(block),
			rawBlock: block,
		});
	}

	return entries;
};

const findThemeInlineBlock = (
	css: string,
): { start: number; end: number; content: string } | null => {
	const match = css.match(/@theme\s+inline\s*\{/);
	if (!match || match.index === undefined) return null;

	const openBraceIndex = match.index + match[0].length - 1;
	let depth = 0;
	for (let i = openBraceIndex; i < css.length; i += 1) {
		if (css[i] === "{") depth += 1;
		else if (css[i] === "}") {
			depth -= 1;
			if (depth === 0) {
				return {
					start: match.index,
					end: i + 1,
					content: css.slice(match.index, i + 1),
				};
			}
		}
	}
	return null;
};

const parseThemeFontTokens = (css: string): Map<string, string> => {
	const tokens = new Map<string, string>();
	const block = findThemeInlineBlock(css);
	if (!block) return tokens;

	const tokenPattern = /^\s*--font-([a-z0-9-]+)\s*:\s*([^;]+);/gm;
	for (const match of block.content.matchAll(tokenPattern)) {
		tokens.set(match[1], match[2].trim());
	}
	return tokens;
};

const extractCssVarRef = (value: string | undefined): string | null => {
	if (!value) return null;
	const match = value.match(/^var\((--[a-z0-9-]+)\)$/i);
	return match?.[1] ?? null;
};

const inferFallback = (family: ScannedFontFamily, assignedSlots: Set<string>): string => {
	if (assignedSlots.has("mono") && !assignedSlots.has("sans") && !assignedSlots.has("serif")) {
		return "monospace";
	}
	if (assignedSlots.has("serif") && !assignedSlots.has("sans") && !assignedSlots.has("mono")) {
		return "serif";
	}
	if (/\b(mono|code|console|terminal)\b/i.test(family.name)) return "monospace";
	if (/\b(serif|garamond|playfair|merriweather|lora|georgia|baskerville)\b/i.test(family.name)) {
		return "serif";
	}
	return "sans-serif";
};

const formatFamilySummary = (family: ScannedFontFamily): string => {
	const weights = Array.from(new Set(family.variants.map((v) => v.weight)));
	const styles = Array.from(new Set(family.variants.map((v) => v.style)));
	const kind = family.isVariable ? "variable" : "static";
	const fileLabel = family.fileCount === 1 ? "1 file" : `${family.fileCount} files`;
	return `${color.bold(family.name)} ${color.dim(`(${kind}: ${weights.join(", ")} | ${styles.join(", ")} | ${fileLabel})`)}`;
};

const promptCustomClassNames = async (promptMessage: string): Promise<string[]> => {
	const input = handleCancel(
		await p.text({
			message: promptMessage,
			placeholder: "display (or comma-separated: display, accent)",
			validate: (raw) => {
				const names = (raw ?? "").split(",").map(normalizeClassName).filter(Boolean);
				if (names.length === 0) {
					return "Enter at least one class name (letters, numbers, hyphens)";
				}
			},
		}),
	);

	return Array.from(new Set(input.split(",").map(normalizeClassName).filter(Boolean)));
};

const promptClassesForFont = async (
	family: ScannedFontFamily,
	mode: "selective" | "add",
	claimedBy: Map<string, string>,
	existingDefaultLabel: string | null,
): Promise<string[]> => {
	const slugOptionValue = `__slug__:${family.slug}`;
	const slugClass = `font-${family.slug}`;
	const isStandardName = STANDARD_SLOTS.some((s) => s.slot === family.slug);

	const options: { value: string; label: string; hint?: string }[] = [];

	if (mode === "add" && !isStandardName) {
		options.push({
			value: slugOptionValue,
			label: slugClass,
			hint: `Utility class for ${family.name}`,
		});
	}

	for (const { slot, label, hint } of STANDARD_SLOTS) {
		const owner = claimedBy.get(slot);
		const slotHint = owner
			? `${hint} (overrides ${owner})`
			: slot === "sans" && existingDefaultLabel
				? `${hint} (currently ${existingDefaultLabel})`
				: hint;
		options.push({ value: slot, label, hint: slotHint });
	}

	if (mode === "selective" && !isStandardName) {
		options.push({
			value: slugOptionValue,
			label: slugClass,
			hint: `Utility class for ${family.name}`,
		});
	}

	options.push({
		value: "__custom__",
		label: "Custom class name...",
		hint: "e.g. font-display, font-accent",
	});

	const selected = handleCancel(
		await p.multiselect({
			message: `Which Tailwind classes should use ${family.name}?`,
			options,
			initialValues: mode === "add" && !isStandardName ? [slugOptionValue] : undefined,
			required: mode === "selective",
		}),
	);

	const resolvedSlots: string[] = [];
	for (const item of selected) {
		if (item === "__custom__") {
			const customNames = await promptCustomClassNames(
				`Enter custom Tailwind class name(s) for ${family.name}:`,
			);
			resolvedSlots.push(...customNames);
		} else if (item.startsWith("__slug__:")) {
			resolvedSlots.push(item.slice("__slug__:".length));
		} else {
			resolvedSlots.push(item);
		}
	}

	return Array.from(new Set(resolvedSlots));
};

const formatLocalFontBlock = (
	family: ScannedFontFamily,
	cssVariable: string,
	fallback: string,
): string => {
	const variantLines = family.variants.map((variant) => {
		const srcList = variant.src.map((item) => JSON.stringify(item)).join(", ");
		const lines = [
			"\t\t\t\t\t{",
			`\t\t\t\t\t\tweight: ${JSON.stringify(variant.weight)},`,
			`\t\t\t\t\t\tstyle: ${JSON.stringify(variant.style)},`,
			`\t\t\t\t\t\tsrc: [${srcList}],`,
		];
		if (variant.unicodeRange && variant.unicodeRange.length > 0) {
			const inlineRanges = variant.unicodeRange.map((range) => JSON.stringify(range)).join(", ");
			if (inlineRanges.length <= 70) {
				lines.push(`\t\t\t\t\t\tunicodeRange: [${inlineRanges}],`);
			} else {
				lines.push("\t\t\t\t\t\tunicodeRange: [");
				for (const range of variant.unicodeRange) {
					lines.push(`\t\t\t\t\t\t\t${JSON.stringify(range)},`);
				}
				lines.push("\t\t\t\t\t\t],");
			}
		}
		lines.push("\t\t\t\t\t},");
		return lines.join("\n");
	});

	return [
		"\t\t{",
		"\t\t\tprovider: fontProviders.local(),",
		`\t\t\tname: ${JSON.stringify(family.name)},`,
		`\t\t\tcssVariable: ${JSON.stringify(cssVariable)},`,
		`\t\t\tfallbacks: [${JSON.stringify(fallback)}],`,
		"\t\t\toptions: {",
		"\t\t\t\tvariants: [",
		...variantLines,
		"\t\t\t\t],",
		"\t\t\t},",
		"\t\t},",
	].join("\n");
};

const indentExistingBlock = (rawBlock: string): string => {
	const lines = rawBlock.split("\n");
	// Existing blocks extracted from astro.config.mjs start with `{` (unindented on line 0)
	// and keep original indentation on subsequent lines.
	const normalized = lines.map((line, index) => (index === 0 ? `\t\t${line}` : line));
	const lastIndex = normalized.length - 1;
	if (!normalized[lastIndex].trimEnd().endsWith(",")) {
		normalized[lastIndex] = `${normalized[lastIndex]},`;
	}
	return normalized.join("\n");
};

const sortFontTokens = (tokens: Map<string, string>): [string, string][] => {
	const order = ["sans", "heading", "serif", "mono"];
	return Array.from(tokens.entries()).toSorted(([a], [b]) => {
		const idxA = order.indexOf(a);
		const idxB = order.indexOf(b);
		if (idxA !== -1 && idxB !== -1) return idxA - idxB;
		if (idxA !== -1) return -1;
		if (idxB !== -1) return 1;
		return a.localeCompare(b);
	});
};

const updateGlobalCssTheme = (css: string, fontTokens: Map<string, string>): string => {
	const block = findThemeInlineBlock(css);
	if (!block) {
		throw new Error("Could not find `@theme inline { ... }` block in src/styles/global.css.");
	}

	const orderedEntries = sortFontTokens(fontTokens);

	const fontLines = orderedEntries.map(([slot, value]) => `\t--font-${slot}: ${value};`).join("\n");

	// Remove existing --font-* declarations inside @theme inline, then insert the updated block at top.
	const withoutFontLines = block.content.replace(/^\t*--font-[a-z0-9-]+\s*:[^;]+;\r?\n?/gm, "");
	const updatedBlock = withoutFontLines.replace(/(@theme\s+inline\s*\{\r?\n)/, `$1${fontLines}\n`);

	return `${css.slice(0, block.start)}${updatedBlock}${css.slice(block.end)}`;
};

const main = async () => {
	p.intro(color.bgCyan(color.black(" bunestro setup:fonts ")));

	if (!existsSync(ASTRO_CONFIG_PATH) || !existsSync(LAYOUT_PATH) || !existsSync(GLOBAL_CSS_PATH)) {
		p.cancel("Run this script from a Bunestro project root.");
		process.exit(1);
	}

	const astroConfig = readFileSync(ASTRO_CONFIG_PATH, "utf-8");
	const layout = readFileSync(LAYOUT_PATH, "utf-8");
	const globalCss = readFileSync(GLOBAL_CSS_PATH, "utf-8");

	if (!ASTRO_CONFIG_MARKER_RE.test(astroConfig) || !LAYOUT_MARKER_RE.test(layout)) {
		p.cancel(
			"Missing bunestro:fonts:start / bunestro:fonts:end markers in astro.config.mjs or src/layouts/Layout.astro.",
		);
		process.exit(1);
	}

	const scannedFamilies = scanFontFamilies();
	if (scannedFamilies.length === 0) {
		p.note(
			[
				`Drop your font files (${color.cyan(".woff2, .woff, .otf, .ttf")}) into:`,
				`  ${color.cyan("src/assets/fonts/")}`,
				"",
				"Subfolders per font family are supported (e.g. src/assets/fonts/satoshi/).",
				`Then run ${color.cyan("bun run setup:fonts")} again.`,
			].join("\n"),
			"No font files found",
		);
		p.outro("Nothing to update yet.");
		return;
	}

	p.note(
		scannedFamilies.map((family) => `• ${formatFamilySummary(family)}`).join("\n"),
		`Found ${scannedFamilies.length} font ${scannedFamilies.length === 1 ? "family" : "families"} in src/assets/fonts/`,
	);

	const allExistingFonts = parseExistingFonts(astroConfig);
	const scannedSlugs = new Set(scannedFamilies.map((family) => family.slug));
	const otherExistingFonts = allExistingFonts.filter((font) => !scannedSlugs.has(font.slug));
	const existingTokens = parseThemeFontTokens(globalCss);

	const currentDefaultVar = extractCssVarRef(existingTokens.get("sans"));
	const currentDefaultFont =
		otherExistingFonts.find((font) => font.cssVariable === currentDefaultVar) ??
		otherExistingFonts[0] ??
		null;

	let mode: "replace" | "add" = "replace";
	if (otherExistingFonts.length > 0) {
		const existingNames = otherExistingFonts.map((font) => font.name).join(", ");
		mode = handleCancel(
			await p.select({
				message: `Existing font${otherExistingFonts.length === 1 ? "" : "s"} detected (${existingNames}). How should local fonts be applied?`,
				options: [
					{
						value: "replace" as const,
						label: "Replace existing fonts",
						hint: `Swap out ${existingNames} (or selectively override specific Tailwind classes)`,
					},
					{
						value: "add" as const,
						label: "Add on top of existing fonts",
						hint: `Keep ${existingNames} and register local fonts alongside`,
					},
				],
			}),
		);
	}

	// Track desired Tailwind token assignments: slot -> family slug | "__inherit_sans__" | "__keep_existing__:<cssVar>"
	const slotAssignments = new Map<string, string>();
	const claimedBy = new Map<string, string>();
	let replacedHeadingSelectively = false;

	if (scannedFamilies.length === 1) {
		const [singleFamily] = scannedFamilies;

		if (mode === "replace") {
			const scope = handleCancel(
				await p.select({
					message: `Where should ${singleFamily.name} be applied?`,
					options: [
						{
							value: "all" as const,
							label: "Everywhere (body & headings)",
							hint: "Applies to font-sans & font-heading",
						},
						{
							value: "selective" as const,
							label: "Select specific Tailwind classes",
							hint: currentDefaultFont
								? `Keep ${currentDefaultFont.name} for everything else`
								: "Pick individual font-* classes",
						},
					],
				}),
			);

			if (scope === "all") {
				slotAssignments.set("sans", singleFamily.slug);
				slotAssignments.set("heading", "__inherit_sans__");
			} else {
				const chosenSlots = await promptClassesForFont(
					singleFamily,
					"selective",
					claimedBy,
					currentDefaultFont?.name ?? null,
				);
				for (const slot of chosenSlots) {
					slotAssignments.set(slot, singleFamily.slug);
				}
				// If user chose body (font-sans) without headings in selective mode, preserve default font for headings.
				if (
					chosenSlots.includes("sans") &&
					!chosenSlots.includes("heading") &&
					currentDefaultFont
				) {
					slotAssignments.set("heading", `__keep_existing__:${currentDefaultFont.cssVariable}`);
					replacedHeadingSelectively = true;
				}
			}
		} else {
			const chosenSlots = await promptClassesForFont(
				singleFamily,
				"add",
				claimedBy,
				currentDefaultFont?.name ?? null,
			);
			for (const slot of chosenSlots) {
				slotAssignments.set(slot, singleFamily.slug);
			}
			if (chosenSlots.includes("sans") && !chosenSlots.includes("heading") && currentDefaultFont) {
				slotAssignments.set("heading", `__keep_existing__:${currentDefaultFont.cssVariable}`);
				replacedHeadingSelectively = true;
			}
		}
	} else if (mode === "replace") {
		const slotsToConfigure = handleCancel(
			await p.multiselect({
				message: "Which Tailwind font classes do you want to configure?",
				options: [
					...STANDARD_SLOTS.map(({ slot, label, hint }) => ({
						value: slot as string,
						label,
						hint,
					})),
					{
						value: "__per_font__",
						label: "Utility class per font",
						hint: scannedFamilies.map((f) => `font-${f.slug}`).join(", "),
					},
					{
						value: "__custom__",
						label: "Custom class name...",
						hint: "e.g. font-display, font-accent",
					},
				],
				initialValues: ["sans", "heading"],
				required: true,
			}),
		);

		for (const { slot, label, hint } of STANDARD_SLOTS) {
			if (!slotsToConfigure.includes(slot)) continue;

			const options: { value: string; label: string; hint?: string }[] = scannedFamilies.map(
				(family) => ({
					value: family.slug,
					label: family.name,
					hint: family.isVariable ? "variable" : `${family.variants.length} variants`,
				}),
			);

			if (slot === "heading" && slotsToConfigure.includes("sans")) {
				options.push({
					value: "__inherit_sans__",
					label: "Same as body (font-sans)",
					hint: "var(--font-sans)",
				});
			}

			if (currentDefaultFont) {
				options.push({
					value: `__keep_existing__:${currentDefaultFont.cssVariable}`,
					label: `Keep existing (${currentDefaultFont.name})`,
					hint: currentDefaultFont.cssVariable,
				});
			}

			const picked = handleCancel(
				await p.select({
					message: `Which font should be used for ${color.cyan(label)} (${hint})?`,
					options,
				}),
			);
			slotAssignments.set(slot, picked);
		}

		if (slotsToConfigure.includes("__per_font__")) {
			for (const family of scannedFamilies) {
				if (!STANDARD_SLOTS.some((s) => s.slot === family.slug)) {
					slotAssignments.set(family.slug, family.slug);
				}
			}
		}

		if (slotsToConfigure.includes("__custom__")) {
			const customSlots = await promptCustomClassNames(
				"Enter custom Tailwind class name(s) to create:",
			);
			for (const customSlot of customSlots) {
				const picked = handleCancel(
					await p.select({
						message: `Which font should be used for ${color.cyan(`font-${customSlot}`)}?`,
						options: scannedFamilies.map((family) => ({
							value: family.slug,
							label: family.name,
						})),
					}),
				);
				slotAssignments.set(customSlot, picked);
			}
		}

		const assignedSlugs = new Set(slotAssignments.values());
		const unassignedFamilies = scannedFamilies.filter((family) => !assignedSlugs.has(family.slug));
		if (unassignedFamilies.length > 0) {
			const exposeUnassigned = handleCancel(
				await p.confirm({
					message: `Expose unassigned font${unassignedFamilies.length === 1 ? "" : "s"} (${unassignedFamilies.map((f) => f.name).join(", ")}) as Tailwind utility classes (${unassignedFamilies.map((f) => `font-${f.slug}`).join(", ")})?`,
					initialValue: true,
				}),
			);
			if (exposeUnassigned) {
				for (const family of unassignedFamilies) {
					slotAssignments.set(family.slug, family.slug);
				}
			}
		}
	} else {
		// Multi-font "add on top" flow: pick classes for each local font family
		for (const family of scannedFamilies) {
			const chosenSlots = await promptClassesForFont(
				family,
				"add",
				claimedBy,
				currentDefaultFont?.name ?? null,
			);
			for (const slot of chosenSlots) {
				slotAssignments.set(slot, family.slug);
				claimedBy.set(slot, family.name);
			}
		}

		if (slotAssignments.has("sans") && !slotAssignments.has("heading") && currentDefaultFont) {
			slotAssignments.set("heading", `__keep_existing__:${currentDefaultFont.cssVariable}`);
			replacedHeadingSelectively = true;
		}
	}

	// Build final Astro CSS variable names for scanned fonts, avoiding CSS self-reference
	// whenever a Tailwind token `--font-<slot>` matches `--font-<slug>` in `@theme inline`.
	const slotsPerFamily = new Map<string, Set<string>>();
	for (const family of scannedFamilies) {
		slotsPerFamily.set(family.slug, new Set());
	}
	for (const [slot, target] of slotAssignments.entries()) {
		slotsPerFamily.get(target)?.add(slot);
	}

	const scannedCssVars = new Map<string, string>();
	for (const family of scannedFamilies) {
		const slots = slotsPerFamily.get(family.slug) ?? new Set<string>();
		const retainsSameSlugToken =
			existingTokens.has(family.slug) && !slotAssignments.has(family.slug);
		const hasSelfCollision = slots.has(family.slug) || retainsSameSlugToken;
		scannedCssVars.set(
			family.slug,
			hasSelfCollision ? `--astro-font-${family.slug}` : `--font-${family.slug}`,
		);
	}

	// Re-point any existing tokens referencing a re-scanned font whose CSS variable name changed
	const renamedScannedVars = new Map<string, string>();
	for (const existing of allExistingFonts) {
		const nextVar = scannedCssVars.get(existing.slug);
		if (nextVar && nextVar !== existing.cssVariable) {
			renamedScannedVars.set(existing.cssVariable, nextVar);
		}
	}

	// Compute updated Tailwind --font-* tokens
	const finalTokens = new Map<string, string>();
	for (const [slot, value] of existingTokens.entries()) {
		const ref = extractCssVarRef(value);
		const renamed = ref ? renamedScannedVars.get(ref) : undefined;
		finalTokens.set(slot, renamed ? `var(${renamed})` : value);
	}
	for (const [slot, target] of slotAssignments.entries()) {
		if (target === "__inherit_sans__") {
			finalTokens.set(slot, "var(--font-sans)");
		} else if (target.startsWith("__keep_existing__:")) {
			finalTokens.set(slot, `var(${target.slice("__keep_existing__:".length)})`);
		} else {
			const cssVar = scannedCssVars.get(target);
			if (cssVar) {
				finalTokens.set(slot, `var(${cssVar})`);
			}
		}
	}

	// If in replace mode and both sans & heading point to the same local font, keep `--font-heading: var(--font-sans)`.
	if (
		!replacedHeadingSelectively &&
		finalTokens.has("sans") &&
		finalTokens.get("heading") === finalTokens.get("sans")
	) {
		finalTokens.set("heading", "var(--font-sans)");
	}

	// Determine which existing fonts stay registered in astro.config.mjs + Layout.astro
	const referencedVars = new Set<string>();
	for (const value of finalTokens.values()) {
		const ref = extractCssVarRef(value);
		if (ref) referencedVars.add(ref);
	}

	const keptExistingFonts =
		mode === "add"
			? otherExistingFonts
			: otherExistingFonts.filter((font) => referencedVars.has(font.cssVariable));

	const removedExistingVars = new Set(
		otherExistingFonts
			.filter((font) => !keptExistingFonts.includes(font))
			.map((font) => font.cssVariable),
	);

	// Clean up any leftover --font-* tokens pointing to removed existing fonts
	for (const [slot, value] of Array.from(finalTokens.entries())) {
		const ref = extractCssVarRef(value);
		if (ref && removedExistingVars.has(ref)) {
			finalTokens.delete(slot);
		}
	}

	// Build updated astro.config.mjs
	const astroFontBlocks: string[] = [
		...keptExistingFonts.map((font) => indentExistingBlock(font.rawBlock)),
		...scannedFamilies.map((family) => {
			const cssVar = scannedCssVars.get(family.slug) ?? `--font-${family.slug}`;
			const fallback = inferFallback(family, slotsPerFamily.get(family.slug) ?? new Set());
			return formatLocalFontBlock(family, cssVar, fallback);
		}),
	];

	let updatedAstroConfig = astroConfig.replace(
		ASTRO_CONFIG_MARKER_RE,
		`// bunestro:fonts:start\n${astroFontBlocks.join("\n")}\n\t\t// bunestro:fonts:end`,
	);
	if (!/\bfontProviders\b/.test(updatedAstroConfig)) {
		updatedAstroConfig = updatedAstroConfig.replace(
			/import\s*\{\s*defineConfig\s*\}\s*from\s*["']astro\/config["'];?/,
			'import { defineConfig, fontProviders } from "astro/config";',
		);
	}

	// Preload primary fonts (body / heading), load secondary utility fonts without eager preload
	const primaryVars = new Set<string>();
	for (const primarySlot of ["sans", "heading"]) {
		const ref = extractCssVarRef(finalTokens.get(primarySlot));
		if (ref && ref !== "--font-sans") primaryVars.add(ref);
	}

	const allActiveVars = [
		...keptExistingFonts.map((font) => font.cssVariable),
		...scannedFamilies.map((family) => scannedCssVars.get(family.slug) ?? `--font-${family.slug}`),
	];

	const layoutFontTags = allActiveVars.map((cssVar) => {
		const shouldPreload = primaryVars.has(cssVar) || allActiveVars.length === 1;
		return shouldPreload
			? `\t\t<Font cssVariable=${JSON.stringify(cssVar)} preload />`
			: `\t\t<Font cssVariable=${JSON.stringify(cssVar)} />`;
	});

	const updatedLayout = layout.replace(
		LAYOUT_MARKER_RE,
		`<!-- bunestro:fonts:start -->\n${layoutFontTags.join("\n")}\n\t\t<!-- bunestro:fonts:end -->`,
	);

	const updatedCss = updateGlobalCssTheme(globalCss, finalTokens);

	writeFileSync(ASTRO_CONFIG_PATH, updatedAstroConfig);
	writeFileSync(LAYOUT_PATH, updatedLayout);
	writeFileSync(GLOBAL_CSS_PATH, updatedCss);

	// Display final summary
	const varToName = new Map<string, string>();
	for (const font of keptExistingFonts) {
		varToName.set(font.cssVariable, `${font.name} (existing)`);
	}
	for (const family of scannedFamilies) {
		const cssVar = scannedCssVars.get(family.slug) ?? `--font-${family.slug}`;
		varToName.set(cssVar, `${family.name} (local)`);
	}

	const summaryLines: string[] = [
		color.bold("Updated files:"),
		`  • ${color.cyan("astro.config.mjs")}`,
		`  • ${color.cyan("src/layouts/Layout.astro")}`,
		`  • ${color.cyan("src/styles/global.css")}`,
		"",
		color.bold("Tailwind classes ready to use:"),
	];

	for (const [slot, value] of sortFontTokens(finalTokens)) {
		const ref = extractCssVarRef(value);
		const label =
			ref === "--font-sans" ? "inherits font-sans" : (ref && varToName.get(ref)) || value;
		summaryLines.push(`  • ${color.green(`font-${slot}`)}  ${color.dim("->")}  ${label}`);
	}

	if (removedExistingVars.size > 0) {
		const removedNames = otherExistingFonts
			.filter((font) => removedExistingVars.has(font.cssVariable))
			.map((font) => font.name)
			.join(", ");
		summaryLines.push("", `${color.dim("Removed unused existing font(s):")} ${removedNames}`);
	}

	p.note(summaryLines.join("\n"), "Fonts configured");
	p.outro(`Run ${color.cyan("bun run dev")} or ${color.cyan("bun run build")} to see your fonts.`);
};

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
