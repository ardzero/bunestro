[![Bunestro](https://bunestro.ardastroid.com/ogImage.webp)](https://bunestro.ardastroid.com/)

# Bunestro

An opinionated Astro starter template setup with Tailwind CSS, React, Shadcn, and Tailwind-motion, along with built-in utilities. [Live deployment](https://bunestro.ardastroid.com/)
Repo: [Github Repo](https://github.com/ardzero/bunestro)

## Getting Started

Create a new project using:

```bash
bun create bunestro@latest my-app
```

Or with npm:

```bash
npm create bunestro@latest my-app
```

### Quick Setup Options

```bash
# Interactive mode (recommended for first time)
bun create bunestro@latest my-app

# Skip all prompts, use defaults
bun create bunestro@latest my-app -y

# Apply a custom shadcn theme creator preset (https://ui.shadcn.com/create?template=astro)
bun create bunestro@latest my-app --preset b27GdQLS

# Open in editor after creation
bun create bunestro@latest my-app --cursor
bun create bunestro@latest my-app --vscode

# Skip dependency installation
bun create bunestro@latest my-app --no-install

# Combine options
bun create bunestro@latest my-app -y --cursor
```

Run with `--help` flag to see all available options:

```bash
bun create bunestro@latest --help
```

## Usage (run locally)

> Requires `bun` or `nodejs` installed and up to date

Go to the `root` folder where `package.json` exists.

> Skip this if you used `bun create bunestro` with dependency installation (default)

```bash
# Using bun
bun install

# Using npm
npm install
```

### Then

```bash
# or
bun run dev

# Using npm
npm run dev
```

> bun is not officially supported by astro, so if you ran into any problems, try using `npm` to see if it works before creating an github issue.

#### Command list

| Command                   | Action                                                  |
| :------------------------ | :------------------------------------------------------ |
| `bun run dev`             | Starts local dev server at `localhost:4321`             |
| `bun run build`           | Build your production site to `./dist/`                 |
| `bun run preview`         | Preview your build locally, before deploying            |
| `bun run setup:fonts`     | Scan `src/assets/fonts/` and configure Astro + Tailwind |
| `bun run shot /route`     | Screenshot a route (mobile + desktop) and report errors |
| `bun run astro ...`       | Run CLI commands like `astro add`, `astro check`        |
| `bun run astro -- --help` | Get help using the Astro CLI                            |

> just replace `bun` with `npm` if you're using npm

## Features

- Astro 7
- Tailwind CSS v4
- React Integration
- [shadcn/ui](https://ui.shadcn.com/) components on [Base UI](https://base-ui.com/)
- [Solar Icons](https://solar-icons.vercel.app/icons) (Bold Duotone)
- Custom utility components
- Theme support (dark and light mode)
- Tailwind CSS animations using [tailwindcss-motion](https://docs.rombo.co/tailwind)
- SEO optimized (SEO component provided)
- Responsive optimized img loader component
- Share modal
- Utilities like `qrCode gen, string shortner, uniqueCode gen, img placeholder, email validation, hashing etc`

## Config

- Data `src/lib/data/*`
- Configure colors in `src/styles/global.css`
- Configure default metadata and title `src/lib/data/siteData.ts`
- Types `src/types/`

## Roadmap

- [x] Add theme support
- [x] Add basic Shadcn components
- [x] Add static img optimization component
- [ ] Add sample responsive components
- [ ] Add state management examples

## Socials

- Website: [ardastroid.com](https://ardastroid.com)
- Email: [hello@ardastroid.com](mailto:hello@ardastroid.com)
- GitHub: [@ardzero](https://github.com/ardzero)

## License

MIT License

Copyright (c) 2026 Ard Astroid / Farhan Ashhab Nur

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
