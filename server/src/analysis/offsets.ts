/**
 * The offset in `newText` of `offset` in `oldText`, from the common prefix and
 * the common suffix of the two texts. An offset names the character after it:
 * an offset in the prefix stays, an offset at the start of the suffix (also at
 * the point of an insertion) moves with the suffix. null when the offset is
 * inside the changed part.
 */
export function mapOffset(oldText: string, newText: string, offset: number): number | null {
  if (offset < 0 || offset > oldText.length) return null;
  const shorter = Math.min(oldText.length, newText.length);
  let prefix = 0;
  while (prefix < shorter && oldText.charCodeAt(prefix) === newText.charCodeAt(prefix)) prefix++;
  let suffix = 0;
  while (
    suffix < shorter - prefix &&
    oldText.charCodeAt(oldText.length - 1 - suffix) === newText.charCodeAt(newText.length - 1 - suffix)
  )
    suffix++;
  if (offset >= oldText.length - suffix) return offset + newText.length - oldText.length;
  if (offset < prefix) return offset;
  return null;
}
