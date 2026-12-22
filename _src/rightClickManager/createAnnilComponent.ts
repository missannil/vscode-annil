import { vscode } from "#deps";
import { generateComponentFiles } from "../componentCreation/generateComponent.js";

type CreationInput = {
  fileName: string;
  pagePath?: string;
};

async function getCreationInput(
  uri: vscode.Uri,
  isPage: boolean,
  inputBox: (options?: vscode.InputBoxOptions) => Thenable<string | undefined>,
): Promise<CreationInput | undefined> {
  const fileName = uri.path.split("/").pop();
  if (fileName === undefined) return undefined;
  const fileNameWithoutExt = fileName.split(".")[0];
  const componentType = isPage ? "页面" : "组件";
  const newFileName = await inputBox({
    prompt: `请输入新${componentType}名称`,
    value: fileNameWithoutExt,
  });
  if (newFileName === undefined) return undefined;

  const pagePath = isPage
    ? await inputBox({
      prompt: "请输入页面路径",
      value: newFileName,
    })
    : undefined;
  if (isPage && pagePath === undefined) return undefined;

  return { fileName: newFileName, ...(pagePath === undefined ? {} : { pagePath }) };
}

export async function createAnnilComponent(
  uri: vscode.Uri,
  isPage: boolean,
  inputBox: (options?: vscode.InputBoxOptions) => Thenable<string | undefined> = vscode.window.showInputBox,
): Promise<void> {
  const creationInput = await getCreationInput(uri, isPage, inputBox);
  if (creationInput === undefined) return;
  const { fileName: newFileName, pagePath } = creationInput;

  const files = generateComponentFiles({
    kind: isPage ? "page" : "component",
    name: newFileName,
    ...(pagePath === undefined ? {} : { pagePath }),
  });
  const newDirUri = vscode.Uri.joinPath(uri, newFileName);
  try {
    await vscode.workspace.fs.stat(newDirUri);
    throw new Error(`目标目录已存在，未覆盖任何文件：${newDirUri.fsPath}`);
  } catch (error) {
    if (!(error instanceof vscode.FileSystemError) || error.code !== "FileNotFound") throw error;
  }

  await vscode.workspace.fs.createDirectory(newDirUri);
  for (const file of files) {
    const fileUri = vscode.Uri.joinPath(newDirUri, file.fileName);
    await vscode.workspace.fs.writeFile(fileUri, new TextEncoder().encode(file.content));
  }
  void vscode.window.showTextDocument(vscode.Uri.joinPath(newDirUri, `${newFileName}.ts`));
}
