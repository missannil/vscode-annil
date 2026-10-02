import { assert, fileURLToPath, path, vscode } from "#deps";
import { describe, it as test } from "mocha";
import { Uri, window, workspace } from "vscode";
import { resolveChunkComponentId } from "../../../../../../_src/core/resolveChunkComponentId.js";
import { waitForStableDiagnostics } from "../../../diagnosticHelper.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "../../../../../../../");

describe("ChunkComponent ID 后缀识别", () => {
  test("只将最后一个下划线后的字段作为 Chunk 标记", () => {
    const names = new Set(["row_customBtn", "customBtn"]);

    assert.strictEqual(resolveChunkComponentId("${index}_row_customBtn", names), "customBtn");
    assert.strictEqual(resolveChunkComponentId("customBtn", names), "customBtn");
    assert.strictEqual(resolveChunkComponentId("row_customBtn_extra", names), undefined);
  });

  test("动态前缀 ID 末段匹配 Chunk，校验事件并仅在节点内部提供作用域", async () => {
    const wxmlUri = Uri.file(
      path.join(projectRoot, "_test/suite/wxmlValidator/element/chunkComponent/chunkEventSuffix/chunkEventSuffix.wxml"),
    );
    const document = await workspace.openTextDocument(wxmlUri);
    await window.showTextDocument(document);

    const diagnostics = await waitForStableDiagnostics(wxmlUri, 1);
    assert.strictEqual(diagnostics.length, 1);
    assert.strictEqual(diagnostics[0].message, `未知数据: "customBtn_label"`);
    assert.strictEqual(diagnostics[0].source, "vscode-annil");
    assert.strictEqual(diagnostics[0].severity, vscode.DiagnosticSeverity.Error);
    assert.strictEqual(diagnostics[0].code, "annil.expression.unknownData");
    assert.strictEqual(diagnostics[0].range.start.line, 6);
    assert.strictEqual(diagnostics[0].range.end.line, 6);
    assert.strictEqual(document.getText(diagnostics[0].range), "customBtn_label");
  });
});
