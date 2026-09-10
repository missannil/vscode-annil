import { assert, fileURLToPath, path, vscode } from "#deps";
import { describe, it as test } from "mocha";
import { Position, Range, Uri, window, workspace, WorkspaceEdit } from "vscode";
import { verifyQuickFixAndFixAll } from "../../../../codeActionHelper.js";
import { waitForDiagnostics, waitForStableDiagnostics } from "../../../../diagnosticHelper.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "../../../../../../../../");

describe("missingAttrTernary", () => {
  test("缺少 Ternary 属性支持 Quick Fix 和 fix-all", async () => {
    const uri = Uri.file(
      path.join(
        projectRoot,
        "_test/suite/wxmlValidator/element/customComponent/missingAttr/missingAttrTernary/missingAttrTernary.wxml",
      ),
    );
    const document = await workspace.openTextDocument(uri);
    await window.showTextDocument(document);
    const diagnostics = await waitForStableDiagnostics(uri, 1);
    const diagnostic = diagnostics.find((item) => item.message === "缺少属性: \"mode\"");
    assert.ok(diagnostic);
    assert.strictEqual(diagnostic.severity, vscode.DiagnosticSeverity.Error);
    await verifyQuickFixAndFixAll(
      uri,
      diagnostic,
      "添加属性 “mode”",
      (current) => current.some((item) => item.message === "缺少属性: \"mode\""),
    );
  });

  test("Ternary 属性的条件变量应校验当前 WXML 作用域", async function() {
    this.timeout(10_000);
    const uri = Uri.file(
      path.join(
        projectRoot,
        "_test/suite/wxmlValidator/element/customComponent/missingAttr/missingAttrTernary/missingAttrTernary.wxml",
      ),
    );
    const document = await workspace.openTextDocument(uri);
    const originalText = document.getText();
    const edit = new WorkspaceEdit();
    edit.insert(
      uri,
      document.positionAt(originalText.length),
      "\n<subInline subInline_mode=\"{{missingCondition ? on : off}}\"></subInline>\n",
    );

    try {
      assert.strictEqual(await workspace.applyEdit(edit), true);
      const diagnostics = await waitForStableDiagnostics(uri, 2);
      const unknownData = diagnostics.find((item) => item.message === "未知数据: \"missingCondition\"");
      assert.ok(unknownData);
      assert.strictEqual(unknownData.code, "annil.customComponent.unknownData");
    } finally {
      const current = await workspace.openTextDocument(uri);
      const restore = new WorkspaceEdit();
      restore.replace(uri, new Range(new Position(0, 0), current.positionAt(current.getText().length)), originalText);
      assert.strictEqual(await workspace.applyEdit(restore), true);
      await waitForDiagnostics(uri, (currentDiagnostics) => currentDiagnostics.length === 1, 10_000);
    }
  });
});
