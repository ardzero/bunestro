#!/usr/bin/env node
import { execa } from "execa";
import * as p from "@clack/prompts";
import color from "picocolors";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { existsSync, readFileSync, rmSync, writeFileSync } from "fs";
import { resolve, dirname, join, basename } from "path";
import { fileURLToPath } from "url";

const REPO_URL = "https://github.com/ardzero/bunestro.git";
const REPO_LINK_PLACEHOLDER_PREFIX = "https://github.com/ardzero/";
// Paths (files or folders) to remove from the created project. Relative to project root.
const PATHS_TO_REMOVE: string[] = [
	"src/assets/svg/Logo.svg",
	"src/pages/test.astro",
	"src/assets/test/img2.jpg",
	"src/assets/test/img3.jpg",
	"packages",
	".github",
	"renovate.json5",
];
// Whether to rename the package.json name to the project name.
const RENAME_PACKAGE_NAME = true;

const getErrorMessage = (error: unknown): string => {
	if (error instanceof Error) return error.message;
	return String(error);
};

const getErrorProp = (error: unknown, key: string): unknown => {
	if (typeof error === "object" && error !== null && key in error) {
		return (error as Record<string, unknown>)[key];
	}
	return undefined;
};

// Get package version
function getVersion(): string {
	try {
		const __filename = fileURLToPath(import.meta.url);
		const __dirname = dirname(__filename);
		const packageJsonPath = join(__dirname, "../package.json");
		const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf-8"));
		return packageJson.version;
	} catch {
		return "0.1.0";
	}
}

const SHADCN_CREATE_URL = "https://ui.shadcn.com/create?template=astro";

const PATCHED_BUTTON_BLOCK = `type ButtonProps = VariantProps<typeof buttonVariants> &
	(
		| (ButtonPrimitive.Props & { href?: never })
		| (React.ComponentProps<"a"> & {
				href: string;
		  })
	);

function Button({
	className,
	variant = "default",
	size = "default",
	children,
	...props
}: ButtonProps) {
	if ("href" in props && props.href !== undefined) {
		return (
			<a
				data-slot="button"
				className={cn(buttonVariants({ variant, size }), className)}
				{...props}
			>
				{children}
			</a>
		);
	}

	return (
		<ButtonPrimitive
			data-slot="button"
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		>
			{children}
		</ButtonPrimitive>
	);
}

export { Button, buttonVariants }`;

interface CliArguments {
	_: (string | number)[];
	y: boolean;
	git?: boolean;
	install?: boolean;
	preset?: string;
	cursor?: boolean;
	vscode?: boolean;
	t3?: boolean;
	h?: boolean;
	v?: boolean;
}

type PackageManager = "bun" | "pnpm" | "yarn" | "npm";
type EditorId = "cursor" | "vscode" | "t3";
type EditorChoice = EditorId | "skip" | null;

type EditorConfig = {
	name: string;
	command: string;
	args: string[];
	getInstallHint: () => string;
};

const getCodeEditorInstallHint = (editorName: string, editorCommand: string): string => {
	if (process.platform === "darwin") {
		return `To add it, open ${editorName}, press Cmd+Shift+P, run "Shell Command: Install '${editorCommand}' command in PATH", then restart your terminal.`;
	}

	if (process.platform === "win32") {
		return `To add it, reinstall ${editorName} with the "Add to PATH" option checked, then restart your terminal.`;
	}

	return `To add it, make sure ${editorName} is installed and its \`${editorCommand}\` launcher is in your PATH, then restart your terminal.`;
};

const EDITORS: Record<EditorId, EditorConfig> = {
	cursor: {
		name: "Cursor",
		command: "cursor",
		args: ["."],
		getInstallHint: () => getCodeEditorInstallHint("Cursor", "cursor"),
	},
	vscode: {
		name: "VS Code",
		command: "code",
		args: ["."],
		getInstallHint: () => getCodeEditorInstallHint("VS Code", "code"),
	},
	t3: {
		name: "T3 Code",
		command: "t3",
		args: ["app", "."],
		getInstallHint: () =>
			"To add it, install the T3 Code desktop app and open it once (it installs the `t3` command), then restart your terminal.",
	},
};

function slugifyPackageName(name: string): string {
	const slug = name
		.toLowerCase()
		.replace(/[\s_]+/g, "-")
		.replace(/[^a-z0-9-]/g, "")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "");
	return slug || "my-app";
}

function applyProjectReadme(projectRoot: string, nameForPackage: string): void {
	const slug = slugifyPackageName(nameForPackage);
	const repoLinkPlaceholder = `${REPO_LINK_PLACEHOLDER_PREFIX}${slug}`;
	const projectReadmePath = resolve(projectRoot, "project_readme.md");
	const readmePath = resolve(projectRoot, "README.md");
	if (!existsSync(projectReadmePath)) return;
	let content = readFileSync(projectReadmePath, "utf-8");
	content = content
		.replace(/\?\{project-name\}/g, nameForPackage)
		.replace(/\?\{repo-link\}/g, repoLinkPlaceholder);
	writeFileSync(readmePath, content);
	rmSync(projectReadmePath, { force: true });
}

function applyProjectAgents(projectRoot: string, nameForPackage: string): void {
	const projectAgentsPath = resolve(projectRoot, "project_agents.md");
	const agentsPath = resolve(projectRoot, "AGENTS.md");
	if (!existsSync(projectAgentsPath)) return;
	const content = readFileSync(projectAgentsPath, "utf-8").replace(
		/\?\{project-name\}/g,
		nameForPackage,
	);
	writeFileSync(agentsPath, content);
	rmSync(projectAgentsPath, { force: true });
}

function replaceReadmeRepoPlaceholder(
	projectRoot: string,
	nameForPackage: string,
	remoteUrl: string,
): void {
	const slug = slugifyPackageName(nameForPackage);
	const placeholder = `${REPO_LINK_PLACEHOLDER_PREFIX}${slug}`;
	const readmePath = resolve(projectRoot, "README.md");
	if (!existsSync(readmePath)) return;
	let content = readFileSync(readmePath, "utf-8");
	const displayUrl = remoteUrl
		.replace(/^git@github\.com:(.+?)(\.git)?$/, "https://github.com/$1")
		.replace(/^git@gitlab\.com:(.+?)(\.git)?$/, "https://gitlab.com/$1")
		.replace(/\.git$/i, "");
	content = content.split(placeholder).join(displayUrl);
	writeFileSync(readmePath, content);
}

function validateProjectName(name: string | undefined): string | undefined {
	if (!name) return "Project name is required";
	if (name === ".") return; // Allow current directory
	if (!/^(\.\/)?[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(name)) {
		return "Project name must start with a letter or number and contain only letters, numbers, and hyphens";
	}
	const dirName = name.startsWith("./") ? name.slice(2) : name;
	if (existsSync(resolve(process.cwd(), dirName))) {
		return `Directory "${dirName}" already exists`;
	}
}

async function promptForProjectName(): Promise<string> {
	const response = await p.text({
		message: "Where should we create your new project?",
		placeholder: "./subsequent-star",
		validate: validateProjectName,
	});

	if (p.isCancel(response)) {
		p.cancel("Operation cancelled");
		process.exit(0);
	}

	return response as string;
}

function normalizePresetInput(raw: string | undefined): string {
	const trimmed = (raw ?? "").trim();
	if (!trimmed) return "";

	// Support pasting "--preset b27GdQLS" directly from the shadcn theme creator button
	const withoutFlag = trimmed.replace(/^--preset(?:=|\s+)/, "").trim();

	if (/^https?:\/\//i.test(withoutFlag)) {
		try {
			const parsed = new URL(withoutFlag);
			const presetParam = parsed.searchParams.get("preset")?.trim();
			if (presetParam) return presetParam;
		} catch {
			// fall through to validation
		}
	}

	return withoutFlag;
}

function validatePresetInput(value: string | undefined): string | undefined {
	if (!value || !value.trim()) return;

	const normalized = normalizePresetInput(value);
	if (/^https?:\/\//i.test(normalized)) {
		return "Paste a preset ID (e.g. b27GdQLS) or a ui.shadcn.com/create?preset=... URL";
	}
	if (!/^[a-zA-Z0-9_-]+$/.test(normalized)) {
		return "Preset ID should only contain letters, numbers, hyphens, or underscores";
	}
}

function getShadcnApplyCommand(
	packageManager: PackageManager,
	preset: string,
): { command: string; args: string[] } {
	const shadcnArgs = ["shadcn@latest", "apply", "--preset", preset, "-y"];

	if (packageManager === "bun") {
		return { command: "bunx", args: ["--bun", ...shadcnArgs] };
	}
	if (packageManager === "pnpm") {
		return { command: "pnpm", args: ["dlx", ...shadcnArgs] };
	}
	return { command: "npx", args: shadcnArgs };
}

type AstroFontEntry = {
	name: string;
	cssVariable: string;
	weights: string[];
	fallback: string;
};

const GENERIC_FONT_FAMILIES = new Set([
	"sans-serif",
	"serif",
	"monospace",
	"cursive",
	"fantasy",
	"system-ui",
	"ui-sans-serif",
	"ui-serif",
	"ui-monospace",
	"ui-rounded",
	"emoji",
	"math",
	"fangsong",
]);

function slugifyFontName(name: string): string {
	return name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

function getDefaultFallbackForSlot(slot: string): string {
	if (slot === "mono") return "monospace";
	if (slot === "serif") return "serif";
	return "sans-serif";
}

function resolveFontWeightsFromInstalledPackage(
	projectRoot: string,
	fontsourcePackages: string[],
	slug: string,
): string[] {
	const candidates = [
		...fontsourcePackages.filter((pkg) => pkg.endsWith(`/${slug}`)),
		`@fontsource-variable/${slug}`,
		`@fontsource/${slug}`,
	];

	for (const pkg of new Set(candidates)) {
		const pkgDir = resolve(projectRoot, "node_modules", pkg);
		if (!existsSync(pkgDir)) continue;

		// Variable fontsource packages declare exact min/max weight range in index.css (e.g. "300 900").
		const indexCssPath = resolve(pkgDir, "index.css");
		if (existsSync(indexCssPath)) {
			try {
				const css = readFileSync(indexCssPath, "utf-8");
				const rangeMatch = css.match(/font-weight:\s*(\d+\s+\d+)\s*;/);
				if (rangeMatch?.[1]) {
					return [rangeMatch[1]];
				}
			} catch {
				// ignore and fall through to metadata.json
			}
		}

		const metadataPath = resolve(pkgDir, "metadata.json");
		if (existsSync(metadataPath)) {
			try {
				const metadata = JSON.parse(readFileSync(metadataPath, "utf-8")) as {
					weights?: unknown;
				};
				if (Array.isArray(metadata.weights) && metadata.weights.length > 0) {
					return metadata.weights.map(String);
				}
			} catch {
				// ignore malformed metadata
			}
		}
	}

	return ["400", "500", "600", "700"];
}

function removeFontsourcePackagesFromPackageJson(projectRoot: string, packages: string[]): void {
	const packageJsonPath = resolve(projectRoot, "package.json");
	if (!existsSync(packageJsonPath)) return;

	try {
		const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf-8")) as Record<
			string,
			unknown
		>;
		let changed = false;
		for (const section of ["dependencies", "devDependencies"]) {
			const deps = packageJson[section];
			if (!deps || typeof deps !== "object") continue;
			const record = deps as Record<string, unknown>;
			for (const pkg of packages) {
				if (pkg in record) {
					delete record[pkg];
					changed = true;
				}
			}
		}
		if (changed) {
			writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, "\t") + "\n");
		}
	} catch {
		// ignore package.json cleanup errors
	}
}

// Convert @fontsource imports added by `shadcn apply` into Astro's Fonts API config + <Font /> preloads.
async function convertPresetFontsToAstroApi(
	projectRoot: string,
	packageManager: PackageManager,
	shouldInstall: boolean,
): Promise<boolean> {
	const globalCssPath = resolve(projectRoot, "src/styles/global.css");
	const astroConfigPath = resolve(projectRoot, "astro.config.mjs");
	const layoutPath = resolve(projectRoot, "src/layouts/Layout.astro");

	if (!existsSync(globalCssPath) || !existsSync(astroConfigPath) || !existsSync(layoutPath)) {
		return false;
	}

	const globalCss = readFileSync(globalCssPath, "utf-8");
	const astroConfig = readFileSync(astroConfigPath, "utf-8");
	const layout = readFileSync(layoutPath, "utf-8");

	const fontsourceImportPattern =
		/^@import\s+["'](@fontsource(?:-variable)?\/[^"']+)["'];?\r?\n?/gm;
	const fontsourcePackages = Array.from(
		new Set(Array.from(globalCss.matchAll(fontsourceImportPattern), (match) => match[1])),
	);
	if (fontsourcePackages.length === 0) return false;

	const themeBlockMatch = globalCss.match(/@theme\s+inline\s*\{[\s\S]*?\}/);
	if (!themeBlockMatch) return false;

	const astroConfigMarkerPattern = /\/\/ bunestro:fonts:start[\s\S]*?\/\/ bunestro:fonts:end/;
	const layoutMarkerPattern = /<!-- bunestro:fonts:start -->[\s\S]*?<!-- bunestro:fonts:end -->/;
	if (!astroConfigMarkerPattern.test(astroConfig) || !layoutMarkerPattern.test(layout)) {
		return false;
	}

	const fontsByVar = new Map<string, AstroFontEntry>();
	const updatedThemeBlock = themeBlockMatch[0].replace(
		/(--font-(sans|heading|serif|mono)\s*:\s*)([^;]+)(;)/g,
		(fullMatch, prefix: string, slot: string, rawValue: string, suffix: string) => {
			const trimmedValue = rawValue.trim();
			if (trimmedValue.startsWith("var(")) return fullMatch;

			const tokens = trimmedValue
				.split(",")
				.map((token) => token.trim().replace(/^["']|["']$/g, ""))
				.filter(Boolean);
			if (tokens.length === 0) return fullMatch;

			const primaryName = tokens[0].replace(/\s+Variable$/i, "").trim();
			if (!primaryName || GENERIC_FONT_FAMILIES.has(primaryName.toLowerCase())) {
				return fullMatch;
			}

			const slug = slugifyFontName(primaryName);
			if (!slug) return fullMatch;

			const lastToken = tokens.at(-1)?.toLowerCase() ?? "";
			const fallback = GENERIC_FONT_FAMILIES.has(lastToken)
				? lastToken
				: getDefaultFallbackForSlot(slot);
			const cssVariable = `--font-${slug}`;

			if (!fontsByVar.has(cssVariable)) {
				const weights = resolveFontWeightsFromInstalledPackage(
					projectRoot,
					fontsourcePackages,
					slug,
				);
				fontsByVar.set(cssVariable, { name: primaryName, cssVariable, weights, fallback });
			}

			return `${prefix}var(${cssVariable})${suffix}`;
		},
	);

	const astroFonts = Array.from(fontsByVar.values());
	if (astroFonts.length === 0) return false;

	const updatedCss = globalCss
		.replace(fontsourceImportPattern, "")
		.replace(themeBlockMatch[0], updatedThemeBlock);

	const fontsConfigEntries = astroFonts
		.map(
			(font) =>
				`\t\t{\n\t\t\tprovider: fontProviders.fontsource(),\n\t\t\tname: ${JSON.stringify(font.name)},\n\t\t\tcssVariable: ${JSON.stringify(font.cssVariable)},\n\t\t\tweights: [${font.weights.map((weight) => JSON.stringify(weight)).join(", ")}],\n\t\t\tfallbacks: [${JSON.stringify(font.fallback)}],\n\t\t},`,
		)
		.join("\n");

	const updatedAstroConfig = astroConfig.replace(
		astroConfigMarkerPattern,
		`// bunestro:fonts:start\n${fontsConfigEntries}\n\t\t// bunestro:fonts:end`,
	);

	const layoutFontTags = astroFonts
		.map((font) => `\t\t<Font cssVariable=${JSON.stringify(font.cssVariable)} preload />`)
		.join("\n");

	const updatedLayout = layout.replace(
		layoutMarkerPattern,
		`<!-- bunestro:fonts:start -->\n${layoutFontTags}\n\t\t<!-- bunestro:fonts:end -->`,
	);

	writeFileSync(globalCssPath, updatedCss);
	writeFileSync(astroConfigPath, updatedAstroConfig);
	writeFileSync(layoutPath, updatedLayout);

	if (shouldInstall) {
		const removeSubcommand = packageManager === "npm" ? "uninstall" : "remove";
		try {
			await execa(packageManager, [removeSubcommand, ...fontsourcePackages], {
				cwd: projectRoot,
				stdio: "pipe",
			});
		} catch {
			removeFontsourcePackagesFromPackageJson(projectRoot, fontsourcePackages);
		}
	} else {
		removeFontsourcePackagesFromPackageJson(projectRoot, fontsourcePackages);
	}

	return true;
}

// Re-apply Bunestro's href link support after `shadcn apply` overwrites src/components/ui/button.tsx.
function patchButtonForHref(projectRoot: string): boolean {
	const buttonPath = resolve(projectRoot, "src/components/ui/button.tsx");
	if (!existsSync(buttonPath)) return false;

	const content = readFileSync(buttonPath, "utf-8");
	if (content.includes('React.ComponentProps<"a">') && content.includes('"href" in props')) {
		return true;
	}

	const buttonBlockPattern =
		/function Button\([\s\S]*?export\s*\{\s*Button\s*,\s*buttonVariants\s*\};?/;
	if (!buttonBlockPattern.test(content)) {
		return false;
	}

	let updated = content.replace(buttonBlockPattern, `${PATCHED_BUTTON_BLOCK};`);
	if (!/import\s+\*\s+as\s+React\s+from\s+["']react["']/.test(updated)) {
		updated = `import * as React from "react";\n${updated}`;
	}
	if (!updated.startsWith("// This component is patched")) {
		updated = `// This component is patched to also support \`href\` links alongside Base UI ButtonPrimitive.\n${updated}`;
	}

	writeFileSync(buttonPath, updated);
	return true;
}

function showHelp(): void {
	console.clear();
	p.intro(color.bgCyan(color.black(" create-bunestro ")));

	console.log(color.bold("\nUsage:"));
	console.log(`  ${color.cyan("bun create bunestro")} ${color.dim("[project-name] [options]")}`);

	p.note(
		`${color.cyan("bun create bunestro my-app")}\n  Create a new project with interactive prompts\n\n` +
			`${color.cyan("bun create bunestro my-app -y")}\n  Create with all defaults (install deps, init git)\n\n` +
			`${color.cyan("bun create bunestro my-app --preset b27GdQLS")}\n  Create and apply a shadcn theme creator preset\n\n` +
			`${color.cyan("bun create bunestro my-app --cursor --git")}\n  Create and open in Cursor with git initialized\n\n` +
			`${color.cyan("bun create bunestro my-app --no-install")}\n  Create without installing dependencies`,
		"Examples",
	);

	console.log(color.bold("\nOptions:"));
	console.log(`  ${color.cyan("-y, --yes")}              Skip all prompts and use defaults`);
	console.log(
		`  ${color.cyan("--preset <id>")}          Apply a shadcn preset ID or URL from ui.shadcn.com/create`,
	);
	console.log(`  ${color.cyan("--git")}                  Initialize git repository`);
	console.log(`  ${color.cyan("--no-git")}               Skip git initialization`);
	console.log(`  ${color.cyan("--install")}              Install dependencies`);
	console.log(`  ${color.cyan("--no-install")}           Skip dependency installation`);
	console.log(`  ${color.cyan("--cursor")}               Open project in Cursor after creation`);
	console.log(`  ${color.cyan("--vscode")}               Open project in VS Code after creation`);
	console.log(`  ${color.cyan("--t3")}                   Open project in T3 Code after creation`);
	console.log(`  ${color.cyan("-h, --help")}             Show this help message`);
	console.log(`  ${color.cyan("-v, --version")}          Show version number`);

	p.outro(`For more info: ${color.underline(color.cyan("https://github.com/ardzero/bunestro"))}`);
}

// Parse CLI arguments
const argv = yargs(hideBin(process.argv))
	.help(false)
	.version(false)
	.option("y", {
		alias: "yes",
		type: "boolean",
		description: "Skip all prompts and use defaults (install deps, init git)",
		default: false,
	})
	.option("git", {
		type: "boolean",
		description: "Initialize git repository",
		default: undefined,
	})
	.option("install", {
		type: "boolean",
		description: "Install dependencies",
		default: undefined,
	})
	.option("preset", {
		type: "string",
		description: "Apply a shadcn preset ID or URL from ui.shadcn.com/create",
		default: undefined,
	})
	.option("cursor", {
		type: "boolean",
		description: "Open project in Cursor after creation",
	})
	.option("vscode", {
		type: "boolean",
		description: "Open project in VS Code after creation",
	})
	.option("t3", {
		type: "boolean",
		description: "Open project in T3 Code after creation",
	})
	.option("h", {
		alias: "help",
		type: "boolean",
		description: "Show help",
	})
	.option("v", {
		alias: "version",
		type: "boolean",
		description: "Show version",
	})
	.parse() as CliArguments;

// Handle help flag
if (argv.h) {
	showHelp();
	process.exit(0);
}

// Handle version flag
if (argv.v) {
	console.clear();
	p.intro(color.bgCyan(color.black(" create-bunestro ")));
	console.log(`\n  ${color.bold("Version:")} ${color.cyan(getVersion())}`);
	p.outro(color.dim("https://github.com/ardzero/bunestro"));
	process.exit(0);
}

async function main(): Promise<void> {
	console.clear();

	p.intro(color.bgCyan(color.black(" create-bunestro ")));

	let projectName: string = (argv._[0] as string | undefined) || "";
	let useCurrentDir = false;

	// Prompt for project name if not provided or if provided name already exists
	if (!projectName) {
		projectName = await promptForProjectName();
	} else {
		// Validate provided project name
		projectName = projectName.startsWith("./") ? projectName.slice(2) : projectName;

		const validationError = validateProjectName(projectName);
		if (validationError) {
			p.log.error(validationError);
			projectName = await promptForProjectName();
		}
	}

	// Handle current directory
	if (projectName === ".") {
		useCurrentDir = true;

		// Check if current directory is empty
		const { readdirSync } = await import("fs");
		const files = readdirSync(process.cwd());
		const visibleFiles = files.filter((file) => !file.startsWith("."));

		if (visibleFiles.length > 0) {
			p.cancel(
				"Current directory is not empty. Please use an empty directory or specify a new project name.",
			);
			process.exit(1);
		}
	} else {
		// Strip ./ prefix if present (in case it wasn't stripped earlier)
		if (projectName.startsWith("./")) {
			projectName = projectName.slice(2);
		}

		// Final validation
		const validationError = validateProjectName(projectName);
		if (validationError) {
			p.cancel(validationError);
			process.exit(1);
		}
	}

	// Clone template
	const s = p.spinner();
	s.start("Cloning template");
	const tempDir = useCurrentDir ? ".bunestro-temp" : projectName;
	try {
		await execa("git", ["clone", "--depth", "1", REPO_URL, tempDir]);
		s.stop("Template cloned");
	} catch (error) {
		s.stop("Failed to clone template");
		const message = getErrorMessage(error);

		// Provide helpful error messages based on error type
		if (
			message.includes("Could not resolve host") ||
			message.includes("unable to access") ||
			message.includes("Failed to connect")
		) {
			p.log.error("Network error: Unable to reach GitHub");
			p.log.info("Please check your internet connection and try again.");
		} else if (message.includes("Repository not found")) {
			p.log.error("Repository not found");
			p.log.info(`The template repository at ${REPO_URL} could not be found.`);
		} else if (message.includes("already exists")) {
			p.log.error(`Directory "${tempDir}" already exists`);
			p.log.info("Please choose a different project name or remove the existing directory.");
		} else {
			p.log.error("Error details:");
			p.log.info(message);
		}

		process.exit(1);
	}

	const projectRoot = useCurrentDir ? process.cwd() : resolve(process.cwd(), projectName);
	const nameForPackage = useCurrentDir ? basename(projectRoot) : projectName;

	// Remove .git directory and CLI-related folders
	s.start("Cleaning up");
	try {
		const targetDir = useCurrentDir ? tempDir : projectName;

		// Remove .git directory
		const gitPath = resolve(process.cwd(), targetDir, ".git");
		if (existsSync(gitPath)) {
			rmSync(gitPath, { recursive: true, force: true });
		}

		for (const pathToRemove of PATHS_TO_REMOVE) {
			const fullPath = resolve(process.cwd(), targetDir, pathToRemove);
			if (existsSync(fullPath)) {
				try {
					rmSync(fullPath, { recursive: true, force: true });
				} catch {
					// ignore per-path errors
				}
			}
		}

		// If using current directory, move files from temp to current
		if (useCurrentDir) {
			const { copyFile, mkdir, readdir } = await import("fs/promises");
			const { dirname, join } = await import("path");

			async function copyDir(src: string, dest: string): Promise<void> {
				const entries = await readdir(src, { withFileTypes: true });

				for (const entry of entries) {
					const srcPath = join(src, entry.name);
					const destPath = join(dest, entry.name);

					if (entry.isDirectory()) {
						await mkdir(destPath, { recursive: true });
						await copyDir(srcPath, destPath);
					} else {
						await mkdir(dirname(destPath), { recursive: true });
						await copyFile(srcPath, destPath);
					}
				}
			}

			await copyDir(tempDir, process.cwd());

			// Remove temp directory
			const tempPath = resolve(process.cwd(), tempDir);
			if (existsSync(tempPath)) {
				rmSync(tempPath, { recursive: true, force: true });
			}
		}

		applyProjectReadme(projectRoot, nameForPackage);
		applyProjectAgents(projectRoot, nameForPackage);

		if (RENAME_PACKAGE_NAME) {
			const packageJsonPath = resolve(projectRoot, "package.json");
			if (existsSync(packageJsonPath)) {
				try {
					const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf-8"));
					packageJson.name = slugifyPackageName(nameForPackage);
					writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, "\t") + "\n");
				} catch {
					// ignore
				}
			}
		}

		s.stop("Cleaned up");
	} catch {
		s.stop("Failed to clean up");
		p.log.warn("Could not remove some directories");
		p.log.info("You can manually delete them later.");
		// Don't exit - this is not critical
	}

	// Detect package manager
	const packageManager = detectPackageManager();
	p.log.info(`Detected package manager: ${packageManager}`);

	// Install dependencies
	let shouldInstall = argv.install;

	if (shouldInstall === undefined && argv.y) {
		shouldInstall = true;
	} else if (shouldInstall === undefined) {
		const installResponse = await p.confirm({
			message: "Install dependencies?",
			initialValue: true,
		});

		if (p.isCancel(installResponse)) {
			p.cancel("Operation cancelled");
			process.exit(0);
		}

		shouldInstall = installResponse;
	}

	if (shouldInstall) {
		s.start("Installing dependencies");
		try {
			await execa(packageManager, ["install"], {
				cwd: useCurrentDir ? process.cwd() : resolve(process.cwd(), projectName),
				stdio: "pipe",
			});
			s.stop("Dependencies installed");
		} catch (error) {
			s.stop("Failed to install dependencies");
			const message = getErrorMessage(error);

			if (
				message.includes("ENOTFOUND") ||
				message.includes("network") ||
				message.includes("timeout")
			) {
				p.log.error("Network error during installation");
				p.log.info("You can install dependencies later by running:");
				if (!useCurrentDir) {
					p.log.info(`  cd ${projectName} && ${packageManager} install`);
				} else {
					p.log.info(`  ${packageManager} install`);
				}
			} else if (message.includes("EACCES") || message.includes("permission denied")) {
				p.log.error("Permission error");
				p.log.info("Try running the command with appropriate permissions.");
			} else {
				p.log.error("Installation error:");
				p.log.info(message);
				p.log.info("You can try installing manually:");
				if (!useCurrentDir) {
					p.log.info(`  cd ${projectName} && ${packageManager} install`);
				} else {
					p.log.info(`  ${packageManager} install`);
				}
			}

			// Ask if user wants to continue anyway (-y continues without asking)
			const continueResponse =
				argv.y ||
				(await p.confirm({
					message: "Continue without installing dependencies?",
					initialValue: true,
				}));

			if (p.isCancel(continueResponse) || !continueResponse) {
				p.cancel("Operation cancelled");
				process.exit(1);
			}

			shouldInstall = false; // Update flag for success message
		}
	}

	// Shadcn theme preset (optional)
	let presetId = "";
	if (argv.preset !== undefined) {
		const presetValidationError = validatePresetInput(argv.preset);
		if (presetValidationError) {
			if (argv.y) {
				p.cancel(`Invalid --preset value: ${presetValidationError}`);
				process.exit(1);
			}
			p.log.error(presetValidationError);
			const presetResponse = await p.text({
				message: `Enter a shadcn preset ID from ${color.underline(SHADCN_CREATE_URL)} (leave blank for default):`,
				placeholder: "e.g. b27GdQLS",
				defaultValue: "",
				validate: validatePresetInput,
			});

			if (p.isCancel(presetResponse)) {
				p.cancel("Operation cancelled");
				process.exit(0);
			}

			presetId = normalizePresetInput(String(presetResponse ?? ""));
		} else {
			presetId = normalizePresetInput(argv.preset);
		}
	} else if (!argv.y) {
		const presetResponse = await p.text({
			message: `Shadcn preset ID from ${color.underline(SHADCN_CREATE_URL)} (leave blank for default):`,
			placeholder: "e.g. b27GdQLS",
			defaultValue: "",
			validate: validatePresetInput,
		});

		if (p.isCancel(presetResponse)) {
			p.cancel("Operation cancelled");
			process.exit(0);
		}

		presetId = normalizePresetInput(String(presetResponse ?? ""));
	}

	if (presetId) {
		const { command, args } = getShadcnApplyCommand(packageManager, presetId);
		s.start(`Applying shadcn preset (${presetId})`);
		try {
			await execa(command, args, {
				cwd: projectRoot,
				stdio: "pipe",
			});
			const buttonPatched = patchButtonForHref(projectRoot);
			await convertPresetFontsToAstroApi(projectRoot, packageManager, Boolean(shouldInstall));
			s.stop(`Applied shadcn preset (${presetId})`);
			if (!buttonPatched) {
				p.log.warn(
					"Preset applied, but src/components/ui/button.tsx could not be auto-patched for href links.",
				);
			}
		} catch (error) {
			s.stop(`Failed to apply shadcn preset (${presetId})`);
			const message = getErrorMessage(error);
			p.log.warn("Could not apply the shadcn preset automatically.");
			p.log.info(message);
			p.log.info("You can apply it manually later by running:");
			const manualCommand = `${command} ${args.join(" ")}`;
			if (!useCurrentDir) {
				p.log.info(`  cd ${projectName} && ${manualCommand}`);
			} else {
				p.log.info(`  ${manualCommand}`);
			}
		}
	}

	// Git initialization
	let shouldInitGit = argv.git;

	if (shouldInitGit === undefined && argv.y) {
		shouldInitGit = true;
	} else if (shouldInitGit === undefined) {
		const gitResponse = await p.confirm({
			message: "Initialize a new git repository?",
			initialValue: true,
		});

		if (p.isCancel(gitResponse)) {
			p.cancel("Operation cancelled");
			process.exit(0);
		}

		shouldInitGit = gitResponse;
	}

	let gitInitialized = false;
	if (shouldInitGit) {
		s.start("Initializing git repository");
		try {
			const gitCwd = useCurrentDir ? process.cwd() : resolve(process.cwd(), projectName);
			await execa("git", ["init"], { cwd: gitCwd });
			await execa("git", ["add", "."], { cwd: gitCwd });
			await execa("git", ["commit", "-m", "Initial commit"], { cwd: gitCwd });
			s.stop("Git repository initialized");
			gitInitialized = true;
		} catch (error) {
			s.stop("Git initialization skipped");
			const message = getErrorMessage(error);

			if (message.includes("not found") || message.includes("command not found")) {
				p.log.warn("Git is not installed or not in PATH.");
			} else if (message.includes("user.name") || message.includes("user.email")) {
				p.log.warn("Git user configuration is missing.");
				p.log.info('Run: git config --global user.name "Your Name"');
				p.log.info('     git config --global user.email "you@example.com"');
			}
			// Continue anyway - git init is optional
		}
	}

	// Connect to remote repository
	if (gitInitialized && !argv.y) {
		const connectRemoteResponse = await p.confirm({
			message: "Connect to a remote repository?",
			initialValue: false,
		});

		if (p.isCancel(connectRemoteResponse)) {
			p.log.info("Skipping remote repository setup");
		} else if (connectRemoteResponse) {
			const remoteUrlResponse = await p.text({
				message: "Enter the remote repository URL:",
				placeholder: "https://github.com/username/repo.git",
				validate: (value) => {
					if (!value) return "Remote URL is required";
					if (
						!value.startsWith("https://github.com/") &&
						!value.startsWith("git@github.com:") &&
						!value.startsWith("https://gitlab.com/") &&
						!value.startsWith("git@gitlab.com:")
					) {
						return "Please enter a valid Github or Gitlab repository URL";
					}
				},
			});

			if (p.isCancel(remoteUrlResponse)) {
				p.log.info("Skipping remote repository setup");
			} else {
				const remoteUrl = remoteUrlResponse as string;

				const pushChoice = await p.select({
					message: "What would you like to do?",
					options: [
						{ value: "push", label: "Add remote and push code now" },
						{ value: "connect", label: "Just add remote (don't push yet)" },
					],
					initialValue: "push",
				});

				if (p.isCancel(pushChoice)) {
					p.log.info("Skipping remote repository setup");
				} else {
					const shouldPush = pushChoice === "push";
					s.start(
						shouldPush ? "Connecting and pushing to remote repository" : "Adding remote repository",
					);

					try {
						const gitCwd = useCurrentDir ? process.cwd() : resolve(process.cwd(), projectName);
						await execa("git", ["remote", "add", "origin", remoteUrl], { cwd: gitCwd });
						await execa("git", ["branch", "-M", "main"], { cwd: gitCwd });

						if (shouldPush) {
							await execa("git", ["push", "-u", "origin", "main"], { cwd: gitCwd });
							s.stop("Connected and pushed to remote repository");
							p.log.success(`Successfully pushed to ${remoteUrl}`);
						} else {
							// Set up auto upstream so `git push` works without -u flag
							await execa("git", ["config", "push.autoSetupRemote", "true"], { cwd: gitCwd });
							s.stop("Remote repository added");
							p.log.success(`Remote added: ${remoteUrl}`);
							p.log.info("You can push later with: git push (auto-tracking enabled)");
						}
						replaceReadmeRepoPlaceholder(projectRoot, nameForPackage, remoteUrl);
					} catch (error) {
						s.stop(shouldPush ? "Failed to connect and push" : "Failed to add remote");
						const message = getErrorMessage(error);

						if (
							message.includes("Permission denied") ||
							message.includes("authentication failed")
						) {
							p.log.error("Authentication failed");
							p.log.info("Make sure you have the correct permissions and authentication set up.");
						} else if (message.includes("Repository not found")) {
							p.log.error("Repository not found");
							p.log.info("Make sure the repository exists and the URL is correct.");
						} else if (message.includes("already exists")) {
							p.log.error("Remote 'origin' already exists");
							p.log.info("You can manually set the remote with:");
							p.log.info(`  git remote set-url origin ${remoteUrl}`);
						} else {
							p.log.error("Error:");
							p.log.info(message);
							p.log.info("\nYou can manually connect later with:");
							p.log.info(`  git remote add origin ${remoteUrl}`);
							p.log.info("  git config push.autoSetupRemote true");
							p.log.info("  git push");
						}
					}
				}
			}
		}
	}

	// Open in editor
	let editorChoice: EditorChoice = null;

	if (argv.cursor) {
		editorChoice = "cursor";
	} else if (argv.vscode) {
		editorChoice = "vscode";
	} else if (argv.t3) {
		editorChoice = "t3";
	} else if (!argv.y) {
		const editorResponse = await p.select({
			message: "Open project in editor?",
			options: [
				{ value: "cursor", label: "Cursor" },
				{ value: "vscode", label: "VS Code" },
				{ value: "t3", label: "T3 Code", hint: "t3 app" },
				{ value: "skip", label: "Skip" },
			],
			initialValue: "cursor",
		});

		if (p.isCancel(editorResponse)) {
			editorChoice = "skip";
		} else {
			editorChoice = editorResponse as EditorChoice;
		}
	}

	if (editorChoice && editorChoice !== "skip") {
		const {
			name: editorName,
			command: editor,
			args: editorArgs,
			getInstallHint,
		} = EDITORS[editorChoice];
		const editorCommandLine = [editor, ...editorArgs].join(" ");

		try {
			await execa(editor, editorArgs, {
				cwd: useCurrentDir ? process.cwd() : resolve(process.cwd(), projectName),
			});
			p.log.success(`Opened in ${editorName}`);
		} catch (error) {
			const isMissingCli = getErrorProp(error, "code") === "ENOENT";

			if (isMissingCli) {
				p.log.warn(
					`Could not open ${editorName}: the \`${editor}\` command was not found in your PATH.`,
				);
				p.log.info(getInstallHint());
			} else {
				const shortMessage = getErrorProp(error, "shortMessage");
				const reason = (
					typeof shortMessage === "string" ? shortMessage : getErrorMessage(error)
				).trim();
				p.log.warn(`Could not open ${editorName}: \`${editorCommandLine}\` failed.`);
				p.log.info(`Reason: ${reason}`);
			}

			const openCommand = useCurrentDir
				? editorCommandLine
				: `cd ${projectName} && ${editorCommandLine}`;
			p.log.info(`Open the project manually with ${color.cyan(openCommand)}`);
		}
	}

	// Success message
	let nextSteps = "";
	if (!useCurrentDir) {
		nextSteps += `cd ${projectName}\n`;
	}
	if (!shouldInstall) {
		nextSteps += `${packageManager} install\n`;
	}
	nextSteps += `${packageManager} run dev`;

	p.note(nextSteps, "Next steps");

	p.outro(color.green("All done! 🎉"));
}

function detectPackageManager(): PackageManager {
	// Check if Bun is available and being used
	if ("Bun" in globalThis) return "bun";
	if (process.env.npm_execpath?.includes("bun")) return "bun";
	if (process.argv[1]?.includes("bunx")) return "bun";

	// Check for other package managers
	if (process.env.npm_execpath?.includes("pnpm")) return "pnpm";
	if (process.env.npm_execpath?.includes("yarn")) return "yarn";

	return "npm";
}

main().catch((error: unknown) => {
	if (getErrorProp(error, "isCanceled")) {
		p.cancel("Operation cancelled by user");
		process.exit(0);
	}

	p.log.error("An unexpected error occurred:");
	p.log.info(getErrorMessage(error));
	p.log.info("\nIf this issue persists, please report it at:");
	p.log.info("https://github.com/ardzero/bunestro/issues");
	process.exit(1);
});
