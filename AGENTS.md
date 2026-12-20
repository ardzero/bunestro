# Bunestro

Bunestro is an opinionated Astro js starter template that's used to scaffold projects to be used as the base for light weight web apps or static sites, this repo hold the template and the `create-bunestro` CLI scaffolder and the `@ardly/bunestro` wrapper package.

# What makes Mitty special?

## 1. Focus on simplitcity

We focus on keeping things simple and standardized. so most codebase built with this feels fimiliar to the developer to navigate (folder structure, conventions etc)

## 2. Best Practices and performance

We enforce best practices and performant way of doing things by code and structure conventions, linting rules etc so it's harder to fall into common pitfalls when working on a astrojs project.

## A note from Ard

I like ambitious ideas, simple systems, and software that feels obvious. Do not preserve complexity just because it already exists. Do not introduce machinery because it looks architecturally impressive. Understand the real constraint, then fight for the smallest model that makes the correct behavior unsurprising.

Channel both "measure twice, cut once" and "yagni". Fight scope creep. Try to honor the dev's intent in both a minimal and realistic fashion. If you do not know the answer or do not understand something, say so, instead of guessing.

The rest of this document is meant to help you navigate the codebase and make changes effectively. Think of these instructions less as "hard rules", more as "good defaults". The developer's preferences should be able to override anything here.

## Easy ways to break things here

1. **Template-only files leaking into scaffolds.** Anything added for `bunestro` itself (workflows, docs, configs) that should not ship to user scaffoled projects must be listed in `PATHS_TO_REMOVE` inside `packages/create-bunestro/cli.ts`.
2. **Drift between template files and scaffold files.** When you change scripts, tooling, or `src/` layout, update `project_agents.md` and `project_readme.md` too.
3. **Overwriting `src/styles/global.css`.** Never replace `global.css` wholesale. Edit theme variables in place, and put custom CSS in a separate file under `src/styles/` imported from the layout.

## Verifying

- Before handing back or pushing, run `bun run verify` (runs `oxfmt --check`, `oxlint`, and `astro sync && bun check`).
- Run `bun run build` when changing Astro config, dependencies, layouts, pages, or assets.
- When touching `packages/create-bunestro/`, also run `bun run --cwd packages/create-bunestro typecheck && bun run --cwd packages/create-bunestro build`.
- Auto-fix formatting and lint with `bun run format` and `bun run lint:fix`.

## Where code lives

- `src/pages/` holds Astro routes.
- `src/components/utils/` holds reusable custom Astro and React utilities.
- `src/lib/data/siteData.ts` holds site metadata, icons, and social defaults, use this when editing side wide metadata/ogimage.
- `scripts/` hold local dev only scripts that devs run locally or at build time only once.
- `packages/create-bunestro/` is the CLI published to npm that's use to scaffold a project from this te.
- `project_readme.md` and `project_agents.md` replace `README.md` and `AGENTS.md` when scaffolding a new project.

## Taste

- Use `bun` as the package manager and `bun check` for typechecking.
- Inferred types over redundant annotations. `any` is the enemy.
- Follow DRY principle (Dont Repeat Yourself)
- Use early returns to keep control flow flat.
- Use descriptive variable and function/const names.
- Prefer `const` arrow functions (`const toggle = () =>`) and name event handlers with a `handle` prefix (`handleClick`, `handleKeyDown`).
- Style with Tailwind classes. In `.astro` files, prefer `className` with `cn` over normal css.
- Only use `useEffect` in React when syncing with an external system. Derive state during render, act in handlers, or use `useSyncExternalStore`.
- When using Motion, import from `"motion/react"`.
- Build accessibility in by default (`aria-label`, keyboard handlers, focusable controls where not already handled by the headless ui).
- Skip comments that restate the code. Write a short comment only for a constraint, quirk, or non-obvious invariant.
- Keep `src/components/ui/` owning base primitive styles instead of restyling primitives from scratch at call sites.
- Never open a PR unless explicitly asked.
- If a rule here fights the task in front of you, say so loudly and get sign-off before breaking it.

## Using reference GitHub repo links

When the user provides a GitHub repo link as a reference, you may clone it inside `./.ref/` without Git metadata so there is no Git conflict with this repo. Analyze the relevant code thoroughly, and do not run code inside `./.ref/` unless explicitly asked.
