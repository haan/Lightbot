import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [tailwindcss()],
  // Playwright traces contain HTML; writing them must not reload another test's page.
  server: { watch: { ignored: ["**/.tmp/**"] } },
});

