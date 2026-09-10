import { assert, fileURLToPath, path } from "#deps";
import { describe, it as test } from "mocha";
import { Position, Range, Uri, window, workspace, WorkspaceEdit } from "vscode";
import { waitForDiagnostics, waitForDiagnosticUpdate, waitForStableDiagnostics } from "../../../../diagnosticHelper.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "../../../../../../../../");

describe("complexExpression", () => {
  test("不误报成员、下标、函数调用、加法和三元表达式", async function() {
    this.timeout(10_000);
    const wxmlUri = Uri.file(
      path.join(
        projectRoot,
        "_test/suite/wxmlValidator/element/nativeComponent/expression/complexExpression/complexExpression.wxml",
      ),
    );
    const document = await workspace.openTextDocument(wxmlUri);
    await window.showTextDocument(document);

    const diagnosticsReady = waitForDiagnosticUpdate(wxmlUri, (current) => current.length === 0);
    assert.deepStrictEqual(await diagnosticsReady, []);

    const tsUri = Uri.file(
      path.join(
        projectRoot,
        "_test/suite/wxmlValidator/element/nativeComponent/expression/complexExpression/complexExpression.ts",
      ),
    );
    const tsDocument = await workspace.openTextDocument(tsUri);
    await window.showTextDocument(tsDocument);
    assert.deepStrictEqual(await waitForDiagnostics(tsUri, (current) => current.length === 0), []);
  });

  test("复杂逻辑表达式中的未知变量应分别报告", async function() {
    this.timeout(10_000);
    const wxmlUri = Uri.file(
      path.join(
        projectRoot,
        "_test/suite/wxmlValidator/element/nativeComponent/expression/complexExpression/complexExpression.wxml",
      ),
    );
    const document = await workspace.openTextDocument(wxmlUri);
    const originalText = document.getText();
    const edit = new WorkspaceEdit();
    edit.insert(wxmlUri, document.positionAt(originalText.length), "\n<view class=\"{{a && b}}\"></view>\n");

    try {
      assert.strictEqual(await workspace.applyEdit(edit), true);
      const diagnostics = await waitForStableDiagnostics(wxmlUri, 2);
      assert.deepStrictEqual(
        diagnostics.map((diagnostic) => diagnostic.message),
        ["未知数据: \"a\"", "未知数据: \"b\""],
      );
    } finally {
      const current = await workspace.openTextDocument(wxmlUri);
      const restore = new WorkspaceEdit();
      restore.replace(
        wxmlUri,
        new Range(
          new Position(0, 0),
          current.positionAt(current.getText().length),
        ),
        originalText,
      );
      assert.strictEqual(await workspace.applyEdit(restore), true);
      await waitForDiagnostics(wxmlUri, (currentDiagnostics) => currentDiagnostics.length === 0, 10_000);
    }
  });

  test("原生组件三元表达式的条件变量应校验作用域", async function() {
    this.timeout(10_000);
    const wxmlUri = Uri.file(
      path.join(
        projectRoot,
        "_test/suite/wxmlValidator/element/nativeComponent/expression/complexExpression/complexExpression.wxml",
      ),
    );
    const document = await workspace.openTextDocument(wxmlUri);
    const originalText = document.getText();
    const edit = new WorkspaceEdit();
    edit.insert(
      wxmlUri,
      document.positionAt(originalText.length),
      "\n<view class=\"{{missingCondition ? selectedProfile.enabled : profile.enabled}}\"></view>\n",
    );

    try {
      assert.strictEqual(await workspace.applyEdit(edit), true);
      const diagnostics = await waitForStableDiagnostics(wxmlUri, 1);
      assert.deepStrictEqual(
        diagnostics.map((diagnostic) => diagnostic.message),
        ["未知数据: \"missingCondition\""],
      );
    } finally {
      const current = await workspace.openTextDocument(wxmlUri);
      const restore = new WorkspaceEdit();
      restore.replace(
        wxmlUri,
        new Range(new Position(0, 0), current.positionAt(current.getText().length)),
        originalText,
      );
      assert.strictEqual(await workspace.applyEdit(restore), true);
      await waitForDiagnostics(wxmlUri, (currentDiagnostics) => currentDiagnostics.length === 0, 10_000);
    }
  });

  test("三元表达式应忽略字符串字面量并精确校验条件变量", async function() {
    this.timeout(10_000);
    const wxmlUri = Uri.file(
      path.join(
        projectRoot,
        "_test/suite/wxmlValidator/element/nativeComponent/expression/complexExpression/complexExpression.wxml",
      ),
    );
    const document = await workspace.openTextDocument(wxmlUri);
    const originalText = document.getText();
    const edit = new WorkspaceEdit();
    edit.insert(
      wxmlUri,
      document.positionAt(originalText.length),
      "\n<view class=\"{{ currentCenter === 'shop' ? 'bg-primary text-white' : 'bg-neutral-lightest text-neutral-dark' }}\"></view>\n",
    );

    try {
      assert.strictEqual(await workspace.applyEdit(edit), true);
      assert.deepStrictEqual(await waitForStableDiagnostics(wxmlUri, 0), []);
    } finally {
      const current = await workspace.openTextDocument(wxmlUri);
      const restore = new WorkspaceEdit();
      restore.replace(
        wxmlUri,
        new Range(new Position(0, 0), current.positionAt(current.getText().length)),
        originalText,
      );
      assert.strictEqual(await workspace.applyEdit(restore), true);
      await waitForDiagnostics(wxmlUri, (currentDiagnostics) => currentDiagnostics.length === 0, 10_000);
    }
  });

  test("三元表达式未知条件变量的范围不应包含空格和字符串", async function() {
    this.timeout(10_000);
    const wxmlUri = Uri.file(
      path.join(
        projectRoot,
        "_test/suite/wxmlValidator/element/nativeComponent/expression/complexExpression/complexExpression.wxml",
      ),
    );
    const document = await workspace.openTextDocument(wxmlUri);
    const originalText = document.getText();
    const edit = new WorkspaceEdit();
    edit.insert(
      wxmlUri,
      document.positionAt(originalText.length),
      "\n<view class=\"{{ missingCenter === 'shop' ? 'on' : 'off' }}\"></view>\n",
    );

    try {
      assert.strictEqual(await workspace.applyEdit(edit), true);
      const diagnostics = await waitForStableDiagnostics(wxmlUri, 1);
      assert.strictEqual(diagnostics.length, 1);
      assert.strictEqual(diagnostics[0].message, "未知数据: \"missingCenter\"");
      assert.strictEqual(document.getText(diagnostics[0].range), "missingCenter");
    } finally {
      const current = await workspace.openTextDocument(wxmlUri);
      const restore = new WorkspaceEdit();
      restore.replace(
        wxmlUri,
        new Range(new Position(0, 0), current.positionAt(current.getText().length)),
        originalText,
      );
      assert.strictEqual(await workspace.applyEdit(restore), true);
      await waitForDiagnostics(wxmlUri, (currentDiagnostics) => currentDiagnostics.length === 0, 10_000);
    }
  });
});
