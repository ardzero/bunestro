# Bunestro

Bunestro is an opinionated Astro.js starter template that's used to scaffold projects as the base for lightweight web apps or static sites. This repo holds the template, the `create-bunestro` CLI scaffolder, and the `@ardly/bunestro` wrapper package.

## What makes it special?

### 1. Focus on simplicity

We focus on keeping things simple and standardized, so most codebases built with this feel familiar to the developer to navigate (folder structure, conventions, etc.).

### 2. Best practices and performance

We enforce best practices and performant ways of doing things through code and structure conventions, linting rules, etc., so it's harder to fall into common pitfalls when working on an Astro project.

### 3. Vercel free-tier friendly by default

Projects scaffolded with this template are usually deployed on a Vercel Hobby (free) account shared by multiple projects. Design template defaults, components, and tooling to minimize Vercel resource usage (function invocations, runtime image optimization, fast data transfer, etc) while maintaining a good UX and DX. Prefer static pre-rendering, build-time image optimization, and lightweight assets over runtime server work.

## A note from Ard

I like ambitious ideas, simple systems, and software that feels obvious. Do not preserve complexity just because it already exists. Do not introduce machinery because it looks architecturally impressive. Understand the real constraint, then fight for the smallest model that makes the correct behavior unsurprising.

Channel both "measure twice, cut once" and "yagni". Fight scope creep. Try to honor the dev's intent in both a minimal and realistic fashion. If you do not know the answer or do not understand something, say so, instead of guessing.

The rest of this document is meant to help you navigate the codebase and make changes effectively. Think of these instructions less as "hard rules", more as "good defaults". The developer's preferences should be able to override anything here.

## Easy ways to break things here

1. **Template-only files leaking into scaffolds.** Anything added for `bunestro` itself (workflows, docs, configs) that should not ship to user scaffolded projects must be listed in `PATHS_TO_REMOVE` inside `packages/create-bunestro/cli.ts`.
2. **Drift between template files and scaffold files.** When you change scripts, tooling, or `src/` layout, update `project_agents.md` and `project_readme.md` too.
3. **Overwriting `src/styles/global.css`.** Never replace `global.css` wholesale. Edit theme variables in place, and put custom CSS in a separate file under `src/styles/` imported from the layout.

## Verifying

- Before handing back or pushing, run `bun run verify` (runs `oxfmt --check`, `oxlint`, and `astro sync && bun check`). Use `bun run verify:changed` for a faster loop while iterating (format and lint only the changed files).
- Run `bun run check:unused` (knip) after removing or moving code.
- Run `bun run build` when changing Astro config, dependencies, layouts, pages, or assets.
- When touching `packages/create-bunestro/`, also run `bun run --cwd packages/create-bunestro typecheck && bun run --cwd packages/create-bunestro build`.
- Auto-fix formatting and lint with `bun run format` and `bun run lint:fix`.
- For UI changes, start `bun run dev --background`, then `bun run shot /route` and read the screenshots in `.shots/` before handing back. Stop the server with `bun run astro dev stop`.
- Scaffold rules (Astro gotchas, media budget, upgrades) live in `project_agents.md`. They apply here too.

## Pull requests

- Never make a PR unless the developer explicitly asks you to do so.
- Conventional commit titles, plain language: `fix(palette): new searches no longer spike CPU`.
- Body: the problem in a sentence or two, then how you fixed it. In Verification, list your proof (including perf charts or captures).
- UI changes need before/after images; motion or timing needs a short video. Upload PR evidence to GitHub, never commit PR-only screenshots or assets.
- When babysitting: call `watch_pull_request` and end your turn. Do not poll or sleep. Verify each bot finding against the source, fix real ones, dismiss false positives with a written reason. Stay quiet when nothing is new; stop when bots are green on the latest commit.
- Do not commit implementation plans, research notes, or agent scratch files (keep temporary material outside the worktree).

## Where code lives

- `src/pages/` holds Astro routes.
- `src/components/utils/` holds reusable custom Astro and React utilities.
- `src/lib/data/siteData.ts` holds site metadata, icons, and social defaults. Use this when editing site-wide metadata/ogimage.
- `src/assets/fonts/` holds local custom font files; run `bun run setup:fonts` to auto-configure
- `scripts/` holds local dev-only scripts that devs run locally or at build time only once.
- `packages/create-bunestro/` is the CLI published to npm that's used to scaffold a project from this template.
- `project_readme.md` and `project_agents.md` replace `README.md` and `AGENTS.md` when scaffolding a new project.

## Taste

- Use `bun` as the package manager and `bun check` for typechecking.
- Inferred types over redundant annotations. `any` is the enemy (`typescript/no-explicit-any` enforces this).
- Follow the DRY principle (Don't Repeat Yourself).
- Use early returns to keep control flow flat.
- Use descriptive variable and function/const names.
- Prefer `const` arrow functions (`const toggle = () =>`) and name event handlers with a `handle` prefix (`handleClick`, `handleKeyDown`).
- Style with Tailwind classes. Custom `.astro` components should accept a `className?: string` prop (matching React) and merge it onto the element with `class={cn("...", className)}`.
- Use `useEffect` in React only to sync with an external system (DOM, subscriptions, `window` events). Derive state in render, act in handlers, or use `useSyncExternalStore`, and justify any lint exception with `// oxlint-disable-next-line <rule> -- <why>` (`react/set-state-in-effect` and `react/no-deriving-state-in-effects` enforce this).
- When using Motion, import from `"motion/react"`.
- Build accessibility in by default (`aria-label`, keyboard handlers, focusable controls where not already handled by the headless ui).
- Skip comments that restate the code. Write a short comment only for a constraint, quirk, or non-obvious invariant.
- Keep `src/components/ui/` owning base primitive styles instead of restyling primitives from scratch at call sites.
- UI components use Base UI with shadcn (or if it's a custom component, the api should still be shadcn style api).
- Use `@solar-icons/react/bold-duotone` (Bold Duotone) for icons. Shadcn's `components.json` does not support Solar Icons natively, so swap icon imports to `@solar-icons/react/bold-duotone` when adding new shadcn components.
- Fonts are loaded via Astro's Fonts API (`astro.config.mjs` + `<Font />` in `src/layouts/Layout.astro`). Keep the `bunestro:fonts:start` / `bunestro:fonts:end` markers intact so `create-bunestro --preset` and `bun run setup:fonts` can update font configs automatically.
- If a rule here fights the task in front of you, say so loudly and get sign-off before breaking it.

## Using reference GitHub repo links

When the user provides a GitHub repo link as a reference, you may clone it inside `./.ref/` without Git metadata so there is no Git conflict with this repo. Analyze the relevant code thoroughly, and do not run code inside `./.ref/` unless explicitly asked.
