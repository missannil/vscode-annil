import { vscode } from "#deps";
import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { configuration } from "../configuration/index.js";
import { linter } from "../linter/index.js";
import { isComponentUri } from "../utils/uriHelper.js";

type CliOptions = {
  workspaceRoot: string;
  componentFile: string;
};

type CliIo = {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
};

type CheckResult = {
  ok: boolean;
  componentFile: string;
  checkedFiles: string[];
  diagnosticCount: number;
  diagnostics: FormattedDiagnostic[];
};

type FormattedDiagnostic = {
  file: string;
  severity: string;
  code: string | number | null;
  source: string;
  message: string;
  range: {
    start: { line: number; column: number };
    end: { line: number; column: number };
  };
};

const usage = `Usage:
  node scripts/check-component.mjs --workspace-root <path> --component-file <relative-file>

Options:
  --workspace-root <path>       Workspace root (default: current working directory)
  --component-file <path>       Relative path to one component .ts, .json, or .wxml file
  --help                        Show this help

The checker validates only the component containing the selected file.
It reads workspace settings from <workspace-root>/.vscode/settings.json.
`;

const supportedOptions = new Set(["--workspace-root", "--component-file"]);

function getOptionValue(
  args: readonly string[],
  index: number,
  argument: string,
  option: string,
  separatorIndex: number,
): string {
  const value = separatorIndex === -1 ? args[index + 1] : argument.slice(separatorIndex + 1);
  if (value === undefined || value.length === 0 || (separatorIndex === -1 && value.startsWith("--"))) {
    throw new Error(`参数缺少值：${option}`);
  }

  return value;
}

function readOption(
  args: readonly string[],
  index: number,
  values: ReadonlyMap<string, string>,
): { option: string; value: string; nextIndex: number } {
  const argument = args[index];
  if (argument === undefined) throw new Error("参数解析失败。");

  const separatorIndex = argument.indexOf("=");
  const option = separatorIndex === -1 ? argument : argument.slice(0, separatorIndex);
  if (!supportedOptions.has(option)) throw new Error(`未知参数：${option}`);
  if (values.has(option)) throw new Error(`参数不可重复：${option}`);

  const value = getOptionValue(args, index, argument, option, separatorIndex);

  return { option, value, nextIndex: index + (separatorIndex === -1 ? 2 : 1) };
}

function requireValue(values: ReadonlyMap<string, string>, name: string): string {
  const value = values.get(name);
  if (value === undefined) throw new Error(`必须提供 ${name}。`);

  return value;
}

function parseOptions(args: readonly string[], cwd: string): CliOptions | undefined {
  if (args.includes("--help")) return undefined;

  const normalizedArgs = args[0] === "--" ? args.slice(1) : args;
  const values = new Map<string, string>();
  for (let index = 0; index < normalizedArgs.length;) {
    const option = readOption(normalizedArgs, index, values);
    values.set(option.option, option.value);
    index = option.nextIndex;
  }

  const componentFile = requireValue(values, "--component-file");
  if (path.isAbsolute(componentFile) || path.win32.isAbsolute(componentFile)) {
    throw new Error("--component-file 必须是相对于工作区根目录的路径。");
  }

  return {
    workspaceRoot: values.get("--workspace-root") ?? cwd,
    componentFile,
  };
}

function isWithinDirectory(root: string, candidate: string): boolean {
  const relativePath = path.relative(root, candidate);

  return relativePath === ""
    || (relativePath !== ".."
      && !relativePath.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relativePath));
}

function severityName(severity: number): string {
  if (severity === vscode.DiagnosticSeverity.Error) return "error";
  if (severity === vscode.DiagnosticSeverity.Warning) return "warning";
  if (severity === vscode.DiagnosticSeverity.Information) return "information";
  if (severity === vscode.DiagnosticSeverity.Hint) return "hint";

  return "unknown";
}

function diagnosticCode(diagnostic: vscode.Diagnostic): string | number | undefined {
  if (typeof diagnostic.code === "object" && diagnostic.code !== null) return diagnostic.code.value;

  return diagnostic.code;
}

function formatDiagnostics(
  workspaceRoot: string,
  files: Awaited<ReturnType<typeof linter.checkComponent>>,
): FormattedDiagnostic[] {
  return files.flatMap(({ uri, diagnostics }) =>
    diagnostics.map((diagnostic) => ({
      file: path.relative(workspaceRoot, uri.fsPath).split(path.sep).join("/"),
      severity: severityName(diagnostic.severity),
      code: diagnosticCode(diagnostic) ?? null,
      source: diagnostic.source ?? "vscode-annil",
      message: diagnostic.message,
      range: {
        start: {
          line: diagnostic.range.start.line + 1,
          column: diagnostic.range.start.character + 1,
        },
        end: {
          line: diagnostic.range.end.line + 1,
          column: diagnostic.range.end.character + 1,
        },
      },
    }))
  );
}

async function checkComponent(options: CliOptions, cwd: string): Promise<CheckResult> {
  const workspaceRoot = await realpath(path.resolve(cwd, options.workspaceRoot));
  const componentFile = await realpath(path.resolve(workspaceRoot, options.componentFile));
  if (!isWithinDirectory(workspaceRoot, componentFile)) {
    throw new Error("--component-file 必须位于工作区根目录内。");
  }
  if (!(await stat(componentFile)).isFile()) {
    throw new Error("--component-file 必须指向组件文件。");
  }

  const componentUri = vscode.Uri.file(componentFile);
  if (!isComponentUri(componentUri)) {
    throw new Error("目标文件不属于完整组件：同目录必须包含 .ts、.json 和 .wxml 文件。");
  }

  process.env.ANNIL_CLI_WORKSPACE_ROOT = workspaceRoot;
  configuration.initCli();
  const files = await linter.checkComponent(componentUri);
  const diagnostics = formatDiagnostics(workspaceRoot, files);

  return {
    ok: diagnostics.length === 0,
    componentFile: path.relative(workspaceRoot, componentFile).split(path.sep).join("/"),
    checkedFiles: files.map(({ uri }) => path.relative(workspaceRoot, uri.fsPath).split(path.sep).join("/")),
    diagnosticCount: diagnostics.length,
    diagnostics,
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
    const options = parseOptions(args, cwd);
    if (options === undefined) {
      io.stdout(usage);

      return 0;
    }

    const result = await checkComponent(options, cwd);
    io.stdout(`${JSON.stringify(result)}\n`);

    return result.ok ? 0 : 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    io.stderr(`Error: ${message}\n`);

    return 2;
  }
}

const entryPath = process.argv[1];
if (entryPath !== undefined && import.meta.url === pathToFileURL(path.resolve(entryPath)).href) {
  void runCli(process.argv.slice(2)).then((exitCode) => {
    process.exitCode = exitCode;
  });
}
