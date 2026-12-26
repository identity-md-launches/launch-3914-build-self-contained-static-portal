import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative base: the export must work at an IPFS gateway subpath as well as at a name's root.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { target: "es2022", chunkSizeWarningLimit: 700 },
});
