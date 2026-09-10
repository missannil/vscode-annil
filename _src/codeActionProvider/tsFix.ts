import { fs, vscode } from "#deps";
import { parse } from "@babel/parser";
import traverse from "@babel/traverse";
import { isIdentifier, isStringLiteral, isTSPropertySignature, type Node } from "@babel/types";
import { configuration } from "../configuration/index.js";
import { resolveImportedTsPath } from "../core/tsAnalyzer/tsConfigResolver.js";

function getInfo(diagnostic: vscode.Diagnostic): { name?: string; memberStart?: number; memberEnd?: number } {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const info = (diagnostic as any).info as { name?: string; memberStart?: number; memberEnd?: number } | undefined;

  return info ?? {};
}

/** 删除未使用的完整组件字段成员，避免只删除字段名导致残留逗号或值。 */
// eslint-disable-next-line complexity
export function generateUnusedDataDeleteAction(
  document: vscode.TextDocument,
  diagnostic: vscode.Diagnostic,
): vscode.CodeAction | undefined {
  const { memberStart, memberEnd, name } = getInfo(diagnostic);
  if (memberStart === undefined || memberEnd === undefined) return undefined;

  const action = new vscode.CodeAction(`删除未使用数据 “${name ?? ""}”`, vscode.CodeActionKind.QuickFix);
  action.diagnostics = [diagnostic];
  action.edit = new vscode.WorkspaceEdit();

  const startPosition = document.positionAt(memberStart);
  const lineStart = new vscode.Position(startPosition.line, 0);
  const source = document.getText();
  let endOffset = memberEnd;
  while (endOffset < source.length && /[ \t]/.test(source[endOffset] ?? "")) endOffset++;
  if (source[endOffset] === ",") {
    endOffset++;
    if (source[endOffset] === "\r") endOffset++;
    if (source[endOffset] === "\n") endOffset++;
  } else {
    const previousLineEnd = memberStart;
    const previousLineStart = source.lastIndexOf("\n", previousLineEnd - 1) + 1;
    const previousComma = source.lastIndexOf(",", previousLineStart);
    if (previousComma >= 0) {
      action.edit.delete(
        document.uri,
        new vscode.Range(document.positionAt(previousComma), document.positionAt(previousComma + 1)),
      );
    }
  }
  action.edit.delete(document.uri, new vscode.Range(lineStart, document.positionAt(endOffset)));
  const visited = new Set<string>([document.uri.fsPath]);
  addTypePropertyDeleteEdit(document.uri, source, name, action.edit);
  collectImportedTypePropertyDeleteEdits(document.uri.fsPath, source, name, action.edit, visited);

  return action;
}

export function generateUnusedDataIgnoreAction(
  document: vscode.TextDocument,
  diagnostic: vscode.Diagnostic,
): vscode.CodeAction | undefined {
  if (diagnostic.code !== "annil.unusedData" && diagnostic.code !== "annil.suggestInternalData") return undefined;
  const { memberStart } = getInfo(diagnostic);
  if (memberStart === undefined) return undefined;

  const disabledName = diagnostic.code === "annil.suggestInternalData" ? "suggestInternalData" : "unusedData";
  const startPosition = document.positionAt(memberStart);
  const lineStart = new vscode.Position(startPosition.line, 0);
  const linePrefix = document.getText(new vscode.Range(lineStart, startPosition)).match(/^\s*/)?.[0] ?? "";
  const action = new vscode.CodeAction("忽略此未使用诊断", vscode.CodeActionKind.QuickFix);
  action.diagnostics = [diagnostic];
  action.edit = new vscode.WorkspaceEdit();
  action.edit.insert(document.uri, lineStart, `${linePrefix}// annil disable ${disabledName}\n`);

  return action;
}

/** 将 RootComponent 对外字段交给 TypeScript rename provider 改为内部字段。 */
export async function generateSuggestInternalAction(
  document: vscode.TextDocument,
  diagnostic: vscode.Diagnostic,
): Promise<vscode.CodeAction | undefined> {
  const { memberStart, name } = getInfo(diagnostic);
  if (name === undefined || name.startsWith(configuration.innerDataPrefix)) return undefined;

  const newName = `${configuration.innerDataPrefix}${name}`;
  if (memberStart === undefined) return undefined;
  const edit = await vscode.commands.executeCommand<vscode.WorkspaceEdit | undefined>(
    "vscode.executeDocumentRenameProvider",
    document.uri,
    document.positionAt(memberStart),
    newName,
  );

  if (edit === undefined || edit.entries().length === 0) return undefined;
  const action = new vscode.CodeAction(`改为内部字段 “${newName}”`, vscode.CodeActionKind.QuickFix);
  action.diagnostics = [diagnostic];
  action.edit = edit;

  return action;
}

function addTypePropertyDeleteEdit(
  uri: vscode.Uri,
  text: string,
  name: string | undefined,
  edit: vscode.WorkspaceEdit,
): void {
  if (name === undefined) return;
  const ast = parse(text, { sourceType: "module", plugins: ["typescript"] });
  traverse(ast, {
    // eslint-disable-next-line complexity
    TSPropertySignature(path) {
      if (!isTypePropertiesMember(path) || path.node.start == null || path.node.end == null) return;
      const propertyName = getTypePropertyName(path.node.key);
      if (propertyName === undefined || !propertyName.endsWith(`_${name}`)) return;
      const memberStart = positionAt(text, path.node.start);
      const start = new vscode.Position(memberStart.line, 0);
      let endOffset = path.node.end;
      while (endOffset < text.length && /[ \t]/.test(text[endOffset] ?? "")) endOffset++;
      if (text[endOffset] === ";") endOffset++;
      if (text[endOffset] === "\r") endOffset++;
      if (text[endOffset] === "\n") endOffset++;
      edit.delete(uri, new vscode.Range(start, positionAt(text, endOffset)));
    },
  });
}

function collectImportedTypePropertyDeleteEdits(
  importingFsPath: string,
  text: string,
  name: string | undefined,
  edit: vscode.WorkspaceEdit,
  visited: Set<string>,
): void {
  const ast = parse(text, { sourceType: "module", plugins: ["typescript"] });
  traverse(ast, {
    ImportDeclaration(path) {
      const importedPath = resolveImportedTsPath(importingFsPath, path.node.source.value);
      if (importedPath === undefined || visited.has(importedPath)) return;
      const importedDocument = vscode.workspace.textDocuments.find((candidate) =>
        candidate.uri.fsPath === importedPath
      );
      const importedText = importedDocument?.getText() ?? readFileSafe(importedPath);
      if (importedText === undefined) return;
      visited.add(importedPath);
      addTypePropertyDeleteEdit(vscode.Uri.file(importedPath), importedText, name, edit);
      collectImportedTypePropertyDeleteEdits(importedPath, importedText, name, edit, visited);
    },
  });
}

function isTypePropertiesMember(
  path: { findParent: (callback: (parent: { node: Node }) => boolean) => unknown },
): boolean {
  return path.findParent((parent) => {
    if (!isTSPropertySignature(parent.node)) return false;

    return getTypePropertyName(parent.node.key) === "properties";
  }) != null;
}

function getTypePropertyName(key: Node | null | undefined): string | undefined {
  if (isIdentifier(key)) return key.name;
  if (isStringLiteral(key)) return key.value;

  return undefined;
}

function positionAt(text: string, offset: number): vscode.Position {
  let line = 0;
  let character = 0;
  for (let index = 0; index < offset; index++) {
    if (text[index] === "\n") {
      line++;
      character = 0;
    } else {
      character++;
    }
  }

  return new vscode.Position(line, character);
}

/** 安全读取文件文本，读取失败（目录、已删除、权限等）返回 undefined。 */
function readFileSafe(fsPath: string): string | undefined {
  try {
    return fs.readFileSync(fsPath, "utf-8");
  } catch {
    return undefined;
  }
}
