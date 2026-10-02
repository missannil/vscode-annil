import { assert, fileURLToPath, path, vscode } from "#deps";
import { describe, it as test } from "mocha";
import { commands, Uri, window, workspace } from "vscode";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "../../../../../");
const wxmlPath = path.join(projectRoot, "_test/suite/goToDefinition/chunkIdSuffix/chunkIdSuffix.wxml");
const tsPath = path.join(projectRoot, "_test/suite/goToDefinition/chunkIdSuffix/chunkIdSuffix.ts");

describe("ChunkComponent ID 后缀定义跳转", () => {
  test("光标位于动态 ID 的末段标记时跳转到对应 Chunk 声明", async () => {
    const document = await workspace.openTextDocument(Uri.file(wxmlPath));
    await window.showTextDocument(document);
    const offset = document.getText().indexOf("customBtn");
    assert.notStrictEqual(offset, -1);

    const definitions = await commands.executeCommand<vscode.Location[]>(
      "vscode.executeDefinitionProvider",
      document.uri,
      document.positionAt(offset + 2),
    );

    assert.ok(Array.isArray(definitions));
    assert.strictEqual(definitions.length, 1);
    assert.strictEqual(definitions[0].uri.fsPath, tsPath);
    assert.strictEqual(definitions[0].range.start.line, 5);
  });
});
