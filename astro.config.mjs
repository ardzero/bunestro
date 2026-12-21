// @ts-check
import { defineConfig, fontProviders } from "astro/config";

import tailwindcss from "@tailwindcss/vite";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";

// https://astro.build/config
export default defineConfig({
	// must include https:// in the url
	site: "https://bunestro.ardastroid.com",
	integrations: [react(), sitemap()],

	vite: {
		plugins: [tailwindcss()],
	},
	// Managed via Astro's Fonts API (https://docs.astro.build/en/guides/fonts/)
	fonts: [
		// bunestro:fonts:start
		{
			provider: fontProviders.fontsource(),
			name: "Figtree",
			cssVariable: "--font-figtree",
			weights: ["300 900"],
			fallbacks: ["sans-serif"],
		},
		// bunestro:fonts:end
	],
});
