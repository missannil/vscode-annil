/** 从元素 ID 解析对应的 ChunkComponent 变量名。 */
export function resolveChunkComponentId(id: string | undefined, chunkNames: ReadonlySet<string>): string | undefined {
  if (id === undefined || id === "") return undefined;

  const separator = id.lastIndexOf("_");
  const marker = separator < 0 ? id : id.slice(separator + 1);
  if (marker === "") return undefined;

  return chunkNames.has(marker) ? marker : undefined;
}
