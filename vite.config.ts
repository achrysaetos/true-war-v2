import { defineConfig } from "vite";
import { rules } from "./src/friends/build.ts";

/** Figures and fonts keep their names, so that a new version of the page sends only the code again. */
const named = (file: { names: string[] }) => (file.names[0]?.endsWith(".css") ? "assets/[name]-[hash][extname]" : "assets/[name][extname]");

export default defineConfig({ base: "./", plugins: [rules()], build: { target: "es2023", rollupOptions: { output: { assetFileNames: named } } } });
