import { fileURLToPath, URL } from "node:url";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    // Generates src/routeTree.gen.js from the files in src/routes.
    tanstackRouter({ target: "react", autoCodeSplitting: true, disableTypes: true, generatedRouteTree: "./src/routeTree.gen.js" }),
    react(),
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 5173 },
});
