import { createHash } from "node:crypto";
import { build, type Plugin } from "vite";
import { DIGITS } from "./envelope.ts";

/** What is drawn up here once: the battles, and the plans with which beaten generals come back. */
const DRAWN = { battles: "/src/battles/all.ts", returns: "/src/battles/returns.ts" };

/** One module with everything it needs in it, as text. */
async function bundled(entry: string, plugins: Plugin[] = []): Promise<string> {
  const made = await build({
    configFile: false, logLevel: "error", publicDir: false, plugins,
    build: { write: false, target: "es2023", lib: { entry: new URL(entry, import.meta.url).pathname, formats: ["es"] } },
  });
  const [{ output }] = [made].flat() as unknown as { output: [{ code: string }] }[];
  return output[0].code;
}

/**
 * Writes the rules of this build into a file of their own, named by what is in it, and tells the page that name. The battles
 * are drawn up here once and go into the page as plain numbers, so that no browser works them out a little differently.
 */
export async function rules(): Promise<Plugin> {
  const drawn = await Promise.all(Object.entries(DRAWN).map(async ([name, file]) => {
    const made = await import(`data:text/javascript;base64,${Buffer.from(await bundled(`../..${file}`)).toString("base64")}`);
    return [file, `export const ${name} = JSON.parse(${JSON.stringify(JSON.stringify(made[name]))});`];
  }));
  const drawnUp: Plugin = { name: "battles", enforce: "pre", load: (id) => drawn.find(([file]) => id.endsWith(file))?.[1] ?? null };
  const code = await bundled("./rules.ts", [drawnUp]);
  const hash = createHash("sha256").update(code).digest();
  const name = Array.from({ length: 4 }, (_, i) => DIGITS[hash[i] % 62]).join("");
  return {
    ...drawnUp,
    name: "rules",
    config: () => ({ define: { __RULES__: JSON.stringify(name) } }),
    configureServer: (server) => void server.middlewares.use(`/rules/${name}.js`, (_, out) => void out.setHeader("content-type", "text/javascript").end(code)),
    generateBundle() {
      this.emitFile({ type: "asset", fileName: `rules/${name}.js`, source: code });
    },
  };
}
