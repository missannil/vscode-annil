import * as jsonc from "jsonc-parser";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defaultSnippets, snippetNames } from "./defaultSnippets.js";
import { getUserSnippetsPath } from "./getUserSnippetsPath.js";
import type { SnippetDefinition, SnippetFileType } from "./types.js";

function readUserSnippet(fileType: SnippetFileType, snippetName: string): string | undefined {
  const snippetsFilePath = path.join(getUserSnippetsPath(), `${fileType}.json`);
  if (!existsSync(snippetsFilePath)) return undefined;

  const errors: jsonc.ParseError[] = [];
  const parsed: unknown = jsonc.parse(readFileSync(snippetsFilePath, "utf8"), errors, {
    allowTrailingComma: true,
  });
  if (errors.length > 0 || typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`无法解析 Annil 用户代码片段文件：${snippetsFilePath}`);
  }

  const snippets = parsed as SnippetDefinition;
  const body = snippets[snippetName]?.body;

  return body?.join("\n");
}

export function getSnippet(fileType: SnippetFileType, isPage: boolean): string {
  const snippetName = isPage ? snippetNames.page : snippetNames.component;

  return readUserSnippet(fileType, snippetName)
    ?? defaultSnippets[fileType][snippetName]?.body.join("\n")
    ?? "";
}
