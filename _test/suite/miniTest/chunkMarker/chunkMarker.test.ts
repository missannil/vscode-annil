import { assert, fs, path, vscode } from "#deps";
import { describe, it as test } from "mocha";
import { generatePython } from "../../../../_src/miniTest/generator.js";

describe("miniTest ChunkComponent 标记识别", () => {
  test("使用 id 最后一个下划线后的 ChunkComponent 名称识别原生节点", async () => {
    const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (workspacePath === undefined || workspacePath.length === 0) {
      throw new Error("VS Code workspace folder is not available");
    }
    const wxmlPath = path.join(
      workspacePath,
      "_test/suite/miniTest/chunkMarker/chunkMarker.wxml",
    );
    const content = await generatePython(
      wxmlPath,
      fs.readFileSync(wxmlPath, "utf8"),
      { outputPath: "miniTest/components", generatedAttributes: ["class", "style"] },
    );

    assert.match(content, /def getElementOfChunkInline\(self\) -> BaseElement:/);
    assert.match(content, /view\[id\$='chunkInline'\]/);
    assert.doesNotMatch(content, /customComponents/);
    assert.doesNotMatch(content, /miniTest\.components\.chunkInline/);
  });
});
