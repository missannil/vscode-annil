import { assert } from "#deps";
import { describe, it as test } from "mocha";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { runCli } from "../../../_src/cli/createComponent.js";

describe("Agent 组件生成 CLI", () => {
  test("在工作区内生成组件，并拒绝覆盖已有目录", async () => {
    const workspaceRoot = await mkdtemp(path.join(tmpdir(), "annil-create-component-"));
    const parentDir = path.join(workspaceRoot, "miniprogram", "components");
    const snippetsDir = path.join(workspaceRoot, "empty-snippets");
    const previousSnippetsPath = process.env.ANNIL_TEST_SNIPPETS_PATH;
    await mkdir(parentDir, { recursive: true });
    await mkdir(snippetsDir);
    process.env.ANNIL_TEST_SNIPPETS_PATH = snippetsDir;

    try {
      let stdout = "";
      let stderr = "";
      const io = {
        stdout: (text: string): void => {
          stdout += text;
        },
        stderr: (text: string): void => {
          stderr += text;
        },
      };
      const args = [
        "--kind",
        "component",
        "--name",
        "agent-card",
        "--parent-dir",
        "miniprogram/components",
        "--workspace-root",
        workspaceRoot,
      ];

      assert.strictEqual(await runCli(args, workspaceRoot, io), 0, stderr);
      assert.deepStrictEqual(JSON.parse(stdout).files, [
        "agent-card.ts",
        "agent-card.json",
        "agent-card.wxml",
        "agent-card.wxss",
      ]);
      const componentTs = await readFile(path.join(parentDir, "agent-card", "agent-card.ts"), "utf8");
      assert.match(componentTs, /typeEqual<\$AgentCard>\(\)\(annilAgentCard\)/);

      stdout = "";
      stderr = "";
      assert.strictEqual(await runCli(args, workspaceRoot, io), 1);
      assert.match(stderr, /目标目录已存在，拒绝覆盖/);
      assert.strictEqual(await readFile(path.join(parentDir, "agent-card", "agent-card.ts"), "utf8"), componentTs);
    } finally {
      if (previousSnippetsPath === undefined) {
        delete process.env.ANNIL_TEST_SNIPPETS_PATH;
      } else {
        process.env.ANNIL_TEST_SNIPPETS_PATH = previousSnippetsPath;
      }
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("拒绝在工作区外创建组件", async () => {
    const workspaceRoot = await mkdtemp(path.join(tmpdir(), "annil-create-component-"));
    await mkdir(path.join(workspaceRoot, "components"));

    try {
      let stderr = "";
      const exitCode = await runCli(
        [
          "--kind",
          "component",
          "--name",
          "outside-card",
          "--parent-dir",
          "../",
          "--workspace-root",
          workspaceRoot,
        ],
        workspaceRoot,
        {
          stdout: () => undefined,
          stderr: (text) => {
            stderr += text;
          },
        },
      );

      assert.strictEqual(exitCode, 1);
      assert.match(stderr, /必须位于工作区根目录内/);
    } finally {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });
});
