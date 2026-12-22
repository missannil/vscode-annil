import { mkdir, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { type ComponentKind, generateComponentFiles } from "../componentCreation/generateComponent.js";

type CliOptions = {
  kind: ComponentKind;
  name: string;
  parentDir: string;
  workspaceRoot: string;
  pagePath?: string;
};

type CliIo = {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
};

const usage = `Usage:
  pnpm run create-component -- --kind <component|page> --name <name> --parent-dir <relative-dir> [options]

Options:
  --kind <component|page>        Component type to create
  --name <name>                  Component directory and Annil name
  --parent-dir <relative-dir>    Existing parent directory, relative to the workspace root
  --workspace-root <path>        Workspace root (default: current working directory)
  --page-path <route>            Required for pages, e.g. pages/profile/profile
  --help                         Show this help

The new directory is created under <workspace-root>/<parent-dir>/<name>.
Existing directories are never overwritten.
`;

function isComponentKind(value: string | undefined): value is ComponentKind {
  return value === "component" || value === "page";
}

function getArgumentValue(
  args: readonly string[],
  index: number,
  argument: string,
  separatorIndex: number,
  option: string,
): { value: string; nextIndex: number } {
  const value = separatorIndex === -1 ? args[index + 1] : argument.slice(separatorIndex + 1);
  if (value === undefined || value.length === 0 || (separatorIndex === -1 && value.startsWith("--"))) {
    throw new Error(`参数缺少值：${option}`);
  }

  return { value, nextIndex: index + (separatorIndex === -1 ? 2 : 1) };
}

function readOption(
  args: readonly string[],
  index: number,
  supportedOptions: ReadonlySet<string>,
  values: ReadonlyMap<string, string>,
): { option: string; value: string; nextIndex: number } {
  const argument = args[index];
  if (argument === undefined) throw new Error("参数解析失败。");

  const separatorIndex = argument.indexOf("=");
  const option = separatorIndex === -1 ? argument : argument.slice(0, separatorIndex);
  if (!supportedOptions.has(option)) throw new Error(`未知参数：${option}`);
  if (values.has(option)) throw new Error(`参数不可重复：${option}`);

  const { value, nextIndex } = getArgumentValue(args, index, argument, separatorIndex, option);

  return { option, value, nextIndex };
}

function requireValue(values: ReadonlyMap<string, string>, option: string, message: string): string {
  const value = values.get(option);
  if (value === undefined) throw new Error(message);

  return value;
}

function getPagePath(kind: ComponentKind, values: ReadonlyMap<string, string>): string | undefined {
  const pagePath = values.get("--page-path");
  if (kind === "page" && pagePath === undefined) throw new Error("创建页面时必须提供 --page-path。");
  if (kind === "component" && pagePath !== undefined) throw new Error("--page-path 仅适用于 page。");

  return pagePath;
}

function createCliOptions(values: ReadonlyMap<string, string>, cwd: string): CliOptions {
  const kind = values.get("--kind");
  if (!isComponentKind(kind)) throw new Error("--kind 必须是 component 或 page。");

  const name = requireValue(values, "--name", "必须提供 --name。");
  const parentDir = requireValue(values, "--parent-dir", "必须提供 --parent-dir。");
  if (path.isAbsolute(parentDir) || path.win32.isAbsolute(parentDir)) {
    throw new Error("--parent-dir 必须是相对于工作区根目录的路径。");
  }
  const pagePath = getPagePath(kind, values);

  return {
    kind,
    name,
    parentDir,
    workspaceRoot: values.get("--workspace-root") ?? cwd,
    ...(pagePath === undefined ? {} : { pagePath }),
  };
}

function parseOptions(args: readonly string[], cwd: string): CliOptions | undefined {
  if (args.includes("--help")) return undefined;

  const values = new Map<string, string>();
  const supportedOptions = new Set([
    "--kind",
    "--name",
    "--parent-dir",
    "--workspace-root",
    "--page-path",
  ]);
  for (let index = 0; index < args.length; index += 1) {
    const parsedOption = readOption(args, index, supportedOptions, values);
    values.set(parsedOption.option, parsedOption.value);
    index = parsedOption.nextIndex - 1;
  }

  return createCliOptions(values, cwd);
}

function isWithinDirectory(root: string, candidate: string): boolean {
  const relativePath = path.relative(root, candidate);

  return relativePath === ""
    || (relativePath !== ".."
      && !relativePath.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relativePath));
}

function getErrorCode(error: unknown): string | undefined {
  if (!(error instanceof Error) || !("code" in error) || typeof error.code !== "string") return undefined;

  return error.code;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function createInWorkspace(options: CliOptions, cwd: string): Promise<{ directory: string; files: string[] }> {
  const workspaceRoot = await realpath(path.resolve(cwd, options.workspaceRoot));
  const parentDir = await realpath(path.resolve(workspaceRoot, options.parentDir));
  if (!isWithinDirectory(workspaceRoot, parentDir)) {
    throw new Error("--parent-dir 必须位于工作区根目录内。");
  }
  if (!(await stat(parentDir)).isDirectory()) {
    throw new Error("--parent-dir 必须指向一个已存在的目录。");
  }

  const outputDir = path.resolve(parentDir, options.name);
  if (!isWithinDirectory(workspaceRoot, outputDir)) throw new Error("目标目录必须位于工作区根目录内。");
  const files = generateComponentFiles(options);

  try {
    await mkdir(outputDir);
  } catch (error) {
    if (getErrorCode(error) === "EEXIST") throw new Error(`目标目录已存在，拒绝覆盖：${outputDir}`);
    throw error;
  }

  const writtenFiles: string[] = [];
  try {
    for (const file of files) {
      await writeFile(path.join(outputDir, file.fileName), file.content, {
        encoding: "utf8",
        flag: "wx",
      });
      writtenFiles.push(file.fileName);
    }
  } catch (error) {
    throw new Error(
      `组件目录已创建，但写入未完成。已写入：${writtenFiles.join(", ") || "无"}；目录：${outputDir}；原因：${
        messageOf(error)
      }`,
    );
  }

  return {
    directory: path.relative(workspaceRoot, outputDir).split(path.sep).join("/"),
    files: files.map((file) => file.fileName),
  };
}

export async function runCli(
  args: readonly string[],
  cwd = process.cwd(),
  io: CliIo = {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  },
): Promise<number> {
  try {
    const cliArgs = args[0] === "--" ? args.slice(1) : args;
    const options = parseOptions(cliArgs, cwd);
    if (options === undefined) {
      io.stdout(usage);

      return 0;
    }

    const result = await createInWorkspace(options, cwd);
    io.stdout(`${JSON.stringify({ ok: true, ...result })}\n`);

    return 0;
  } catch (error) {
    io.stderr(`Error: ${messageOf(error)}\n`);

    return 1;
  }
}

const entryPath = process.argv[1];
if (entryPath !== undefined && import.meta.url === pathToFileURL(path.resolve(entryPath)).href) {
  void runCli(process.argv.slice(2)).then((exitCode) => {
    process.exitCode = exitCode;
  });
}
