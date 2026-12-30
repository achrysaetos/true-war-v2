import { createHash } from "node:crypto";
import { build, type Plugin } from "vite";

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BATTLES = "/src/battles/all.ts";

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
  const { battles, every } = await import(`data:text/javascript;base64,${Buffer.from(await bundled("../battles/all.ts")).toString("base64")}`);
  const drawnUp = (text: string): Plugin => ({ name: "battles", enforce: "pre", load: (id) => (id.endsWith(BATTLES) ? text : null) });
  const plain = (what: unknown) => `JSON.parse(${JSON.stringify(JSON.stringify(what))})`;
  const code = await bundled("./rules.ts", [drawnUp(`export const battles = ${plain(battles)};`)]);
  const hash = createHash("sha256").update(code).digest();
  const name = Array.from({ length: 4 }, (_, i) => DIGITS[hash[i] % 62]).join("");
  return {
    ...drawnUp(`export const every = ${plain(every)}; export const battles = every.slice(0, ${battles.length});`),
    name: "rules",
    config: () => ({ define: { __RULES__: JSON.stringify(name) } }),
    configureServer: (server) => void server.middlewares.use(`/rules/${name}.js`, (_, out) => void out.setHeader("content-type", "text/javascript").end(code)),
    generateBundle() {
      this.emitFile({ type: "asset", fileName: `rules/${name}.js`, source: code });
    },
  };
}
