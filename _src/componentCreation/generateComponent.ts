import { getSnippet } from "../snippets/getSnippet.js";
import type { SnippetFileType } from "../snippets/types.js";

export type ComponentKind = "component" | "page";

export type ComponentCreationOptions = {
  kind: ComponentKind;
  name: string;
  pagePath?: string;
};

export type GeneratedComponentFile = {
  fileName: string;
  content: string;
};

export type SnippetReader = (fileType: SnippetFileType, isPage: boolean) => string;

const fileTypes = ["typescript", "json", "wxml", "wxss"] as const satisfies readonly SnippetFileType[];

function pascalCase(value: string): string {
  const words = value.match(/[\p{L}\p{N}]+/gu) ?? [];
  const result = words.map(word => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join("");

  return result || "Component";
}

function normalizeName(name: string): void {
  if (
    name.length === 0
    || name === "."
    || name === ".."
    || /[\\/\s_\u0000-\u001f]/u.test(name)
  ) {
    throw new Error("组件名称必须是单个路径片段，且不能包含空格或下划线。");
  }
}

function normalizePagePath(pagePath: string | undefined): string {
  if (pagePath === undefined) {
    throw new Error("创建页面时必须提供 --page-path。");
  }

  const normalizedPath = pagePath.replace(/^\/+/, "");
  const segments = normalizedPath.split("/");
  if (
    normalizedPath.length === 0
    || /[\\\s\u0000-\u001f]/u.test(normalizedPath)
    || segments.some(segment => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error("页面路径必须是有效的相对路由路径，例如 pages/profile/profile。");
  }

  return normalizedPath;
}

function processSnippet(snippet: string, name: string, pagePath?: string): string {
  if (!snippet) return "";

  const componentTypeName = pascalCase(name);
  const componentVariable = `annil${componentTypeName}`;

  return snippet
    .replaceAll("{{componentTypeName}}", componentTypeName)
    .replaceAll("{{componentVariable}}", componentVariable)
    .replaceAll("\\$${1/(.*)/${1:/pascalcase}/}", `$${componentTypeName}`)
    .replace(/\$1/g, () => name)
    .replace(/\$2/g, () => pagePath ?? componentTypeName)
    .replace(/\$0/g, "");
}

export function generateComponentFiles(
  options: ComponentCreationOptions,
  readSnippet: SnippetReader = getSnippet,
): GeneratedComponentFile[] {
  normalizeName(options.name);
  const pagePath = options.kind === "page" ? normalizePagePath(options.pagePath) : undefined;
  const isPage = options.kind === "page";

  return fileTypes.map((fileType) => {
    const content = readSnippet(fileType, isPage);

    return {
      fileName: `${options.name}.${fileType === "typescript" ? "ts" : fileType}`,
      content: fileType === "typescript"
        ? processSnippet(content, options.name, pagePath)
        : content,
    };
  });
}
