import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const extensionRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputFile = path.join(extensionRoot, "out", "cli", "check-component.js");

await build({
  entryPoints: [path.join(extensionRoot, "_src", "cli", "checkComponent.ts")],
  outfile: outputFile,
  bundle: true,
  platform: "node",
  format: "esm",
  mainFields: ["module", "main"],
  target: "node22",
  alias: {
    "#deps": path.join(extensionRoot, "_src", "utils", "cliDeps.ts"),
  },
});

const result = spawnSync(process.execPath, [outputFile, ...process.argv.slice(2)], {
  stdio: "inherit",
});
if (result.error !== undefined) throw result.error;

process.exitCode = result.status ?? 2;
