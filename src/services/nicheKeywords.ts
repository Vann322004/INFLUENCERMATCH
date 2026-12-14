export function mergeNicheKeywords(existing: string[], suggested: string[]): string[] {
  const unique = new Map<string, string>();
  for (const value of [...existing, ...suggested]) {
    const word = value.trim().replace(/^#+/, '').trim().replace(/\s+/g, ' ');
    if (!word || word.length > 100) continue;
    const key = word.toLocaleLowerCase('vi-VN');
    if (!unique.has(key)) unique.set(key, word);
    if (unique.size === 30) break;
  }
  return [...unique.values()];
}
