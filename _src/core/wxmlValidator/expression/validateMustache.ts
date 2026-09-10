import { vscode } from "#deps";
import { ExpressionDiagnosticCode } from "./diagnosticCodes.js";
import { findIllegalOperator } from "./validateIllegalOperator.js";
import { isValidVariableName } from "./validateVariableSyntax.js";

/** 匹配 `{{expr}}` 语法的正则。 */
const MUSTACHE_RE = /\{\{(.+?)\}\}/g;

/** 收集简单 mustache 表达式中的根数据名，不产生诊断。 */
export function collectMustacheDataNames(text: string, usedNames: Set<string>): void {
  for (const match of text.matchAll(MUSTACHE_RE)) {
    const rawExpression = match[1];
    const expr = rawExpression.trim();
    if (expr.includes("(")) continue;
    if (/[?&|=<>!+\-*/%]/.test(expr)) {
      for (const variable of getExpressionVariables(expr)) {
        if (isValidVariableName(variable.name)) usedNames.add(variable.name);
      }
      continue;
    }
    const memberStart = expr.search(/[.\[]/);
    const topVar = memberStart >= 0 ? expr.slice(0, memberStart) : expr;
    if (isValidVariableName(topVar)) usedNames.add(topVar);
  }
}

export type ExpressionVariable = { name: string; offset: number };

/** 校验三元表达式条件中的变量；分支值由调用方的契约规则单独校验。 */
// eslint-disable-next-line complexity -- 三元条件需要区分语法变量、作用域变量与字面量
export function validateTernaryCondition(
  expression: string,
  validNames: ReadonlySet<string>,
  diagnostics: vscode.Diagnostic[],
  sourceStart: vscode.Position,
  usedNames?: Set<string>,
  unknownCode: string = ExpressionDiagnosticCode.unknownData,
  checkScope = true,
): void {
  const questionMark = expression.indexOf("?");
  if (questionMark < 0) return;

  const condition = expression.slice(0, questionMark).trim();
  const conditionOffset = expression.slice(0, questionMark).search(/\S/);
  if (condition.length === 0 || conditionOffset < 0) return;

  const variables = getExpressionVariables(condition);
  const variableNames = new Set(variables.map((variable) => variable.name));
  const conditionWithoutStrings = condition.replace(/(['"])(?:\\.|(?!\1).)*\1/g, (value) => " ".repeat(value.length));
  const parts = conditionWithoutStrings.split(/[&|=<>!+\-*/%()[\],]/g);
  for (const part of parts) {
    const candidate = part.trim().split(/[.[]/, 1)[0];
    if (
      candidate.length === 0
      || variableNames.has(candidate)
      || /^(?:true|false|null|undefined|\d+(?:\.\d+)?)$/.test(candidate)
    ) continue;

    const candidateOffset = condition.indexOf(candidate);
    addExpressionVariableDiagnostic(
      candidate,
      conditionOffset + candidateOffset,
      validNames,
      diagnostics,
      sourceStart,
      usedNames,
      unknownCode,
      checkScope,
    );
  }

  for (const variable of variables) {
    addExpressionVariableDiagnostic(
      variable.name,
      conditionOffset + variable.offset,
      validNames,
      diagnostics,
      sourceStart,
      usedNames,
      unknownCode,
      checkScope,
    );
  }
}

/** 提取表达式中的根变量，成员名、下标内容和保留字不作为数据引用。 */
export function getExpressionVariables(expression: string): ExpressionVariable[] {
  const withoutStrings = expression.replace(/(['"])(?:\\.|(?!\1).)*\1/g, (value) => " ".repeat(value.length));
  const variables: ExpressionVariable[] = [];
  const variablePattern = /[A-Za-z_$][\w$]*/g;
  const reservedNames = new Set(["true", "false", "null", "undefined"]);

  for (const match of withoutStrings.matchAll(variablePattern)) {
    const offset = match.index ?? 0;
    if (reservedNames.has(match[0]) || withoutStrings[offset - 1] === ".") continue;
    variables.push({ name: match[0], offset });
  }

  return variables;
}

/**
 * 扫描文本中的 `{{...}}`，按三层级联校验：
 *   ① 非法运算符 → Error
 *   ② 变量名语法 → Error
 *   ③ 数据名是否在合法集合中 → Error（"未知数据"）
 *
 * 调用方只需传入当前作用域下的有效变量名集合即可。
 */
// eslint-disable-next-line complexity -- 非法运算符→变量语法→数据名 三层级联
export function validateMustacheText(
  text: string,
  validNames: ReadonlySet<string>,
  diagnostics: vscode.Diagnostic[],
  sourceStart: vscode.Position,
  usedNames?: Set<string>,
): void {
  for (const match of text.matchAll(MUSTACHE_RE)) {
    const rawExpression = match[1];
    const expr = rawExpression.trim();
    const expressionOffset = rawExpression.search(/\S/);

    // 跳过内置变量与展开运算符
    if (expr === "item" || expr === "index" || expr.startsWith("...")) continue;

    // ① 非法运算符检测 — 最高优先级
    const illegalOp = findIllegalOperator(expr);
    if (illegalOp !== null) {
      const mustacheStart = getPositionAtMatch(sourceStart, text, match.index ?? 0);
      diagnostics.push(
        createDiagnostic(
          new vscode.Range(
            mustacheStart,
            getPositionAtMatch(sourceStart, text, (match.index ?? 0) + match[0].length),
          ),
          `非法的运算符: "${illegalOp}"`,
          ExpressionDiagnosticCode.illegalOperator,
        ),
      );
      continue;
    }

    // 函数调用暂不做静态推断；其他可静态分析的复杂表达式逐个校验根变量。
    if (expr.includes("(")) continue;
    if (/^[A-Za-z_$][\w$]*-[A-Za-z_$][\w$]*$/.test(expr)) {
      const matchStart = match.index ?? 0;
      diagnostics.push(
        createDiagnostic(
          new vscode.Range(
            getPositionAtMatch(sourceStart, text, matchStart),
            getPositionAtMatch(sourceStart, text, matchStart + expr.length),
          ),
          `无效的变量: "${expr}"`,
          ExpressionDiagnosticCode.invalidVariable,
        ),
      );
      continue;
    }
    if (/[?&|=<>!+\-*/%]/.test(expr)) {
      if (expr.includes("?")) {
        validateTernaryCondition(
          expr,
          validNames,
          diagnostics,
          getPositionAtMatch(sourceStart, text, (match.index ?? 0) + 2 + Math.max(expressionOffset, 0)),
          usedNames,
          ExpressionDiagnosticCode.unknownData,
          false,
        );
      }
      for (const variable of getExpressionVariables(expr)) {
        usedNames?.add(variable.name);
        if (validNames.has(variable.name)) continue;

        const variableOffset = (match.index ?? 0) + 2 + Math.max(expressionOffset, 0) + variable.offset;
        diagnostics.push(
          createDiagnostic(
            new vscode.Range(
              getPositionAtMatch(sourceStart, text, variableOffset),
              getPositionAtMatch(sourceStart, text, variableOffset + variable.name.length),
            ),
            `未知数据: "${variable.name}"`,
            ExpressionDiagnosticCode.unknownData,
          ),
        );
      }

      continue;
    }

    // ② 变量名语法校验
    const memberStart = expr.search(/[.\[]/);
    const topVar = memberStart >= 0 ? expr.slice(0, memberStart) : expr;
    if (!isValidVariableName(topVar)) {
      const matchStart = match.index ?? 0;
      const variableOffset = matchStart + Math.max(match[0].indexOf(topVar), 0);
      diagnostics.push(
        createDiagnostic(
          new vscode.Range(
            getPositionAtMatch(sourceStart, text, variableOffset),
            getPositionAtMatch(sourceStart, text, variableOffset + topVar.length),
          ),
          `无效的变量: "${topVar}"`,
          ExpressionDiagnosticCode.invalidVariable,
        ),
      );
      continue;
    }

    usedNames?.add(topVar);

    // ③ 数据名校验
    if (validNames.has(topVar)) continue;

    const matchStart = match.index ?? 0;
    const variableOffset = matchStart + Math.max(match[0].indexOf(topVar), 0);
    diagnostics.push(
      createDiagnostic(
        new vscode.Range(
          getPositionAtMatch(sourceStart, text, variableOffset),
          getPositionAtMatch(sourceStart, text, variableOffset + topVar.length),
        ),
        `未知数据: "${topVar}"`,
        ExpressionDiagnosticCode.unknownData,
      ),
    );
  }
}

/** 在校验一批属性值时调用，逐个扫描其中的 mustache 表达式。 */
export function validateAttributeValues(
  attributes: Array<[string, string]>,
  validNames: ReadonlySet<string>,
  diagnostics: vscode.Diagnostic[],
  getAttributeValueStart: (name: string, value: string) => vscode.Position,
  usedNames?: Set<string>,
): void {
  for (const [name, value] of attributes) {
    validateMustacheText(value, validNames, diagnostics, getAttributeValueStart(name, value), usedNames);
  }
}

/** 将当前节点内相对偏移转换为 WXML 文档位置。 */
function getPositionAtMatch(sourceStart: vscode.Position, text: string, offset: number): vscode.Position {
  let line = sourceStart.line;
  let character = sourceStart.character;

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

function createDiagnostic(range: vscode.Range, message: string, code: string): vscode.Diagnostic {
  const diagnostic = new vscode.Diagnostic(range, message, vscode.DiagnosticSeverity.Error);
  diagnostic.source = "vscode-annil";
  diagnostic.code = code;

  return diagnostic;
}

function addExpressionVariableDiagnostic(
  name: string,
  offset: number,
  validNames: ReadonlySet<string>,
  diagnostics: vscode.Diagnostic[],
  sourceStart: vscode.Position,
  usedNames: Set<string> | undefined,
  unknownCode: string,
  checkScope: boolean,
): void {
  usedNames?.add(name);
  if (validNames.has(name) || (isValidVariableName(name) && !checkScope)) return;

  const start = getPositionAtMatch(sourceStart, name, offset);
  const code = isValidVariableName(name) ? unknownCode : ExpressionDiagnosticCode.invalidVariable;
  const message = isValidVariableName(name) ? `未知数据: "${name}"` : `无效的变量: "${name}"`;
  diagnostics.push(
    createDiagnostic(
      new vscode.Range(start, new vscode.Position(start.line, start.character + name.length)),
      message,
      code,
    ),
  );
}
