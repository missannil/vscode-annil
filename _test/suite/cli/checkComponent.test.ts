import { assert } from "#deps";
import { describe, it as test } from "mocha";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";

describe("Agent 单组件检查 CLI", () => {
  test("只返回目标组件的 TS、JSON、WXML 诊断", async () => {
    const workspaceRoot = await mkdtemp(path.join(tmpdir(), "annil-check-component-"));
    const targetDir = path.join(workspaceRoot, "components", "target");
    const otherDir = path.join(workspaceRoot, "components", "other");
    const cliPath = path.join(process.cwd(), "out", "cli", "check-component.js");
    await Promise.all([
      mkdir(targetDir, { recursive: true }),
      mkdir(otherDir, { recursive: true }),
    ]);

    try {
      for (const componentDir of [targetDir, otherDir]) {
        const name = path.basename(componentDir);
        await writeFile(
          path.join(componentDir, `${name}.ts`),
          `import { DefineComponent, RootComponent } from "annil";\n`
            + `const rootComponent = RootComponent()({ data: { title: "${name}" } });\n`
            + `DefineComponent({ name: "${name}", rootComponent });\n`,
        );
        await writeFile(path.join(componentDir, `${name}.json`), "{\"component\":true,\"usingComponents\":{}}");
      }
      await writeFile(path.join(targetDir, "target.wxml"), "<unknown-widget />");
      await writeFile(path.join(otherDir, "other.wxml"), "<another-unknown-widget />");

      const result = spawnSync(process.execPath, [
        cliPath,
        "--workspace-root",
        workspaceRoot,
        "--component-file",
        "components/target/target.wxml",
      ], { encoding: "utf8" });
      assert.strictEqual(result.status, 1, result.stderr);

      const output = JSON.parse(result.stdout) as {
        ok: boolean;
        checkedFiles: string[];
        diagnostics: Array<{
          code: string;
          file: string;
          severity: string;
          range: { start: { line: number; column: number }; end: { line: number; column: number } };
        }>;
      };
      assert.strictEqual(output.ok, false);
      assert.deepStrictEqual(output.checkedFiles, [
        "components/target/target.ts",
        "components/target/target.json",
        "components/target/target.wxml",
      ]);
      assert.ok(output.diagnostics.some((diagnostic) =>
        diagnostic.code === "annil.element.unknownTag"
        && diagnostic.file === "components/target/target.wxml"
        && diagnostic.severity === "error"
      ));
      const unusedData = output.diagnostics.find((diagnostic) => diagnostic.code === "annil.unusedData");
      assert.ok(unusedData);
      assert.ok(
        unusedData.range.end.line > unusedData.range.start.line
          || unusedData.range.end.column >= unusedData.range.start.column,
      );
      assert.ok(output.diagnostics.every((diagnostic) => !diagnostic.file.startsWith("components/other/")));
    } finally {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("组件三件套不完整时返回运行错误", async () => {
    const workspaceRoot = await mkdtemp(path.join(tmpdir(), "annil-check-component-"));
    const componentDir = path.join(workspaceRoot, "components", "partial");
    const cliPath = path.join(process.cwd(), "out", "cli", "check-component.js");
    await mkdir(componentDir, { recursive: true });
    await writeFile(path.join(componentDir, "partial.wxml"), "<view />");

    try {
      const result = spawnSync(process.execPath, [
        cliPath,
        "--workspace-root",
        workspaceRoot,
        "--component-file",
        "components/partial/partial.wxml",
      ], { encoding: "utf8" });
      assert.strictEqual(result.status, 2);
      assert.match(result.stderr, /同目录必须包含 \.ts、\.json 和 \.wxml 文件/);
    } finally {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });
});
