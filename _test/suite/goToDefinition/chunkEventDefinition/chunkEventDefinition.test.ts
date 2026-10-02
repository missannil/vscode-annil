import { assert, fileURLToPath, path, vscode } from "#deps";
import { describe, it as test } from "mocha";
import { commands, Uri, window, workspace } from "vscode";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "../../../../../");
const wxmlPath = path.join(projectRoot, "_test/suite/goToDefinition/chunkEventDefinition/chunkEventDefinition.wxml");
const tsPath = path.join(projectRoot, "_test/suite/goToDefinition/chunkEventDefinition/chunkEventDefinition.ts");

describe("ChunkComponent 事件定义跳转", () => {
  test("点击 Chunk 宿主的事件名跳转到 events 配置声明", async () => {
    const document = await workspace.openTextDocument(Uri.file(wxmlPath));
    await window.showTextDocument(document);
    const offset = document.getText().indexOf("customBtn_tap");
    assert.notStrictEqual(offset, -1);

    const definitions = await commands.executeCommand<vscode.Location[]>(
      "vscode.executeDefinitionProvider",
      document.uri,
      document.positionAt(offset + 2),
    );

    assert.ok(Array.isArray(definitions));
    assert.strictEqual(definitions.length, 1);
    assert.strictEqual(definitions[0].uri.fsPath, tsPath);
    assert.strictEqual(definitions[0].range.start.line, 7);
  });
});
