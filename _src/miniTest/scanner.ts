import { parseDocument } from "#deps";
import type * as Domhandler from "domhandler";
import { resolveChunkComponentId } from "../core/resolveChunkComponentId.js";
import { nativeComponents } from "./nativeComponents.js";
import type { ScopeType, TagInfo } from "./types.js";

const defaultAttributes = new Set(["class", "style"]);
const events = ["bind:tap", "catch:tap"];

function firstElement(nodes: readonly Domhandler.ChildNode[]): Domhandler.Element | undefined {
  for (const child of nodes) {
    if (child.type !== "tag") continue;
    const element = child as Domhandler.Element;
    if (element.tagName !== "block") return element;

    const nestedElement = firstElement(element.children);
    if (nestedElement !== undefined) return nestedElement;
  }

  return undefined;
}

export function getWxmlRootTag(text: string): string | undefined {
  const document = parseDocument(text, { xmlMode: true });

  return firstElement(document.childNodes)?.tagName;
}

function hasText(node: Domhandler.Element): boolean {
  const children = node.children.filter(child => child.type !== "comment");

  return children.length > 0 && children.every(child => child.type === "text")
    && children.some(child => child.type === "text" && child.data.trim() !== "");
}

function isConditional(node: Domhandler.Element): boolean {
  return ["wx:if", "wx:elif", "wx:else"].some(key => key in node.attribs);
}

function shouldKeep(node: Domhandler.Element, attributes: readonly string[]): boolean {
  if (!node.attribs.id) return false;

  return Object.keys(node.attribs).some(attribute =>
    defaultAttributes.has(attribute) || attributes.includes(attribute) || attribute.startsWith("data-")
    || events.some(event => attribute.startsWith(event))
  ) || hasText(node);
}

function walk(
  nodes: readonly Domhandler.ChildNode[],
  scope: readonly ScopeType[],
  result: TagInfo[],
  root: { value: boolean },
  attributes: readonly string[],
  chunkMarkers: ReadonlySet<string>,
): void {
  for (const child of nodes) {
    if (child.type !== "tag") continue;
    const node = child as Domhandler.Element;
    if (node.tagName === "block") {
      const nextScope = [...scope];
      if (isConditional(node)) nextScope.push("wxIf");
      if ("wx:for" in node.attribs) nextScope.push("wxFor");
      walk(node.children, nextScope, result, root, attributes, chunkMarkers);
      continue;
    }
    const isRoot = root.value;
    root.value = false;
    const isCustom = !nativeComponents.has(node.tagName);
    const isChunk = !isCustom && resolveChunkComponentId(node.attribs.id, chunkMarkers) !== undefined;
    if (isCustom || isChunk || shouldKeep(node, attributes)) {
      result.push({ element: node, isRoot, scope: [...scope], isCustom, hasInnerText: hasText(node) });
    }

    walk(node.children, scope, result, root, attributes, chunkMarkers);
  }
}

export function scanWxml(
  text: string,
  generatedAttributes: readonly string[],
  chunkMarkers: ReadonlySet<string> = new Set(),
): TagInfo[] {
  const document = parseDocument(text, { xmlMode: true });
  const result: TagInfo[] = [];

  walk(document.childNodes, [], result, { value: true }, generatedAttributes, chunkMarkers);

  return result;
}
