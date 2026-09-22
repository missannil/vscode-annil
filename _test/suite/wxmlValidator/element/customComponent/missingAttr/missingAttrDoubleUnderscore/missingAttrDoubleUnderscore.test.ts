import { assert, fileURLToPath, path, vscode } from "#deps";
import { describe, it as test } from "mocha";
import { Uri } from "vscode";
import {
  applyCodeActionAndWaitForDiagnostics,
  waitForQuickFix,
  withRestoredFixture,
} from "../../../../codeActionHelper.js";
import { waitForStableDiagnostics } from "../../../../diagnosticHelper.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "../../../../../../../../");

describe("missingAttrDoubleUnderscore", () => {
  test("缺少双下划线字段时使用公开属性名并正确修复", async () => {
    const uri = Uri.file(
      path.join(
        projectRoot,
        "_test/suite/wxmlValidator/element/customComponent/missingAttr/missingAttrDoubleUnderscore/missingAttrDoubleUnderscore.wxml",
      ),
    );
    const hasMissing = (diagnostics: readonly vscode.Diagnostic[]): boolean =>
      diagnostics.some((diagnostic) => diagnostic.message.startsWith("缺少属性:"));

    await withRestoredFixture(uri, hasMissing, async () => {
      const document = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(document);
      const diagnostics = await waitForStableDiagnostics(uri, 1);
      const missing = diagnostics.find((diagnostic) => diagnostic.message.startsWith("缺少属性:"));
      assert.ok(missing);
      assert.strictEqual(missing.message, "缺少属性: \"_subInline\"");

      const action = await waitForQuickFix(uri, missing, "添加属性 “_subInline”");
      await applyCodeActionAndWaitForDiagnostics(uri, action, (current) => !hasMissing(current));
      assert.ok(document.getText().includes("_subInline=\"{{subGoods}}\""));
    });
  });
});
