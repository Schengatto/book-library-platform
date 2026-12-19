import type { SearchItem, SearchPage } from "./references-api";

export function flattenUniqueById(pages: SearchPage[]): SearchItem[] {
  const seenIds = new Set<string>();
  const items: SearchItem[] = [];
  for (const item of pages.flatMap((page) => page.items)) {
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      items.push(item);
    }
  }
  return items;
}
