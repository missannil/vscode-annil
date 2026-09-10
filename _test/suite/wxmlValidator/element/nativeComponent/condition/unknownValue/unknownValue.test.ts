import { assert, fileURLToPath, path, vscode } from "#deps";
import { describe, it as test } from "mocha";
import { Uri, window, workspace } from "vscode";
import { waitForStableDiagnostics } from "../../../../diagnosticHelper.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "../../../../../../../../");

describe("conditionUnknownValue", () => {
  test("wx:if 和 wx:elif 的简单条件必须位于当前作用域", async () => {
    const wxmlUri = Uri.file(
      path.join(
        projectRoot,
        "_test/suite/wxmlValidator/element/nativeComponent/condition/unknownValue/unknownValue.wxml",
      ),
    );
    const document = await workspace.openTextDocument(wxmlUri);
    await window.showTextDocument(document);

    const diagnostics = await waitForStableDiagnostics(wxmlUri, 4);
    assert.deepStrictEqual(
      diagnostics.map((diagnostic) => diagnostic.message),
      [
        "未知数据: \"missing\"",
        "未知数据: \"missingA\"",
        "未知数据: \"missingB\"",
        "未知数据: \"missing\"",
      ],
    );

    const expectedValues = ["missing", "missingA", "missingB", "missing"];
    diagnostics.forEach((diagnostic, index) => {
      const value = expectedValues[index];
      const start = document.lineAt(diagnostic.range.start.line).text.indexOf(value);
      assert.strictEqual(diagnostic.source, "vscode-annil");
      assert.strictEqual(diagnostic.severity, vscode.DiagnosticSeverity.Error);
      assert.strictEqual(diagnostic.code, "annil.condition.unknownValue");
      assert.strictEqual(diagnostic.range.start.character, start);
      assert.strictEqual(diagnostic.range.end.character, start + value.length);
    });
  });
});
