import { type Options, parseDocument } from "htmlparser2";
import * as jsonc from "jsonc-parser";
import * as assert from "node:assert";
import * as fs from "node:fs";
import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

import type * as Domhandler from "domhandler";

type Settings = Record<string, unknown>;

const settingsCache = new Map<string, Settings>();

function getSettings(workspaceRoot: string): Settings {
  const cached = settingsCache.get(workspaceRoot);
  if (cached !== undefined) return cached;

  const settingsPath = path.join(workspaceRoot, ".vscode", "settings.json");
  if (!existsSync(settingsPath)) {
    settingsCache.set(workspaceRoot, {});

    return {};
  }

  const errors: jsonc.ParseError[] = [];
  const parsed: unknown = jsonc.parse(readFileSync(settingsPath, "utf8"), errors, {
    allowTrailingComma: true,
  });
  if (
    errors.length > 0
    || typeof parsed !== "object"
    || parsed === null
    || Array.isArray(parsed)
  ) {
    throw new Error(`无法解析工作区设置：${settingsPath}`);
  }

  settingsCache.set(workspaceRoot, parsed as Settings);

  return parsed as Settings;
}

class CliUri {
  public readonly fsPath: string;
  public readonly path: string;
  public readonly scheme = "file";

  private constructor(fsPath: string) {
    this.fsPath = path.resolve(fsPath);
    this.path = this.fsPath;
  }

  public static file(fsPath: string): CliUri {
    return new CliUri(fsPath);
  }

  public toString(): string {
    return `file://${this.fsPath}`;
  }
}

class CliPosition {
  public constructor(public readonly line: number, public readonly character: number) {}
}

class CliRange {
  public readonly start: CliPosition;
  public readonly end: CliPosition;

  public constructor(start: CliPosition, end: CliPosition);
  public constructor(startLine: number, startCharacter: number, endLine: number, endCharacter: number);
  public constructor(
    start: CliPosition | number,
    startCharacterOrEnd: CliPosition | number,
    endLine?: number,
    endCharacter?: number,
  ) {
    if (typeof start === "number") {
      if (typeof startCharacterOrEnd !== "number" || endLine === undefined || endCharacter === undefined) {
        throw new Error("无效的诊断位置范围。");
      }
      this.start = new CliPosition(start, startCharacterOrEnd);
      this.end = new CliPosition(endLine, endCharacter);
    } else {
      if (typeof startCharacterOrEnd === "number") throw new Error("无效的诊断位置范围。");
      this.start = start;
      this.end = startCharacterOrEnd;
    }
  }
}

class CliDiagnostic {
  public source?: string;
  public code?: string | number;

  public constructor(
    public readonly range: CliRange,
    public readonly message: string,
    public readonly severity: number,
  ) {}
}

const diagnosticSeverity = {
  Error: 0,
  Warning: 1,
  Information: 2,
  Hint: 3,
} as const;

const diagnosticCollections = {
  createDiagnosticCollection(): {
    set(uri: CliUri, values: readonly CliDiagnostic[] | undefined): void;
    get(uri: CliUri): readonly CliDiagnostic[] | undefined;
    delete(uri: CliUri): void;
    clear(): void;
    dispose(): void;
  } {
    const diagnostics = new Map<string, readonly CliDiagnostic[]>();

    return {
      set(uri: CliUri, values: readonly CliDiagnostic[] | undefined): void {
        if (values === undefined) {
          diagnostics.delete(uri.fsPath);
        } else {
          diagnostics.set(uri.fsPath, values);
        }
      },
      get(uri: CliUri): readonly CliDiagnostic[] | undefined {
        return diagnostics.get(uri.fsPath);
      },
      delete(uri: CliUri): void {
        diagnostics.delete(uri.fsPath);
      },
      clear(): void {
        diagnostics.clear();
      },
      dispose(): void {
        diagnostics.clear();
      },
    };
  },
};

const workspace = {
  async openTextDocument(uri: CliUri): Promise<{ getText(): string }> {
    const text = await readFile(uri.fsPath, "utf8");

    return { getText: () => text };
  },
  getConfiguration(section: string): { get<T>(key: string, defaultValue?: T): T | undefined } {
    const workspaceRoot = path.resolve(process.env.ANNIL_CLI_WORKSPACE_ROOT ?? process.cwd());
    const settings = getSettings(workspaceRoot);

    return {
      get<T>(key: string, defaultValue?: T): T | undefined {
        const settingKey = section.length > 0 ? `${section}.${key}` : key;
        const value = settings[settingKey];

        return (value === undefined ? defaultValue : value) as T | undefined;
      },
    };
  },
};

const vscode = {
  Uri: CliUri,
  Position: CliPosition,
  Range: CliRange,
  Diagnostic: CliDiagnostic,
  DiagnosticSeverity: diagnosticSeverity,
  languages: diagnosticCollections,
  workspace,
};

export { diagnosticSeverity, vscode };

export { assert, fs, jsonc, parseDocument, path, process };

export type { CliDiagnostic, CliPosition, CliRange, CliUri, Domhandler, Options };
