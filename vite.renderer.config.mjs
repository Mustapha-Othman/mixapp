import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// https://vitejs.dev/config
export default defineConfig(({ mode }) => {
	// Load all .env variables (without the VITE_ restriction) so we can
	// selectively expose non-prefixed keys like PDF_FOOTER.
	const env = loadEnv(mode, process.cwd(), "");

	return {
		publicDir: false,
		plugins: [react(), tailwindcss()],
		define: {
			// Make PDF_FOOTER available in renderer as import.meta.env.PDF_FOOTER
			"import.meta.env.PDF_FOOTER": JSON.stringify(env.PDF_FOOTER ?? ""),
		},
	};
});
