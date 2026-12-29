// アップロード済みの一覧を、続きから読むための計算（「もっと見る」）
// このファイルは Node.js 標準のテストでもそのまま読むので、ほかのファイルを import しない

/** 1回に読む件数 */
export const PAGE_SIZE = 100;

/** 返ってきた件数が頼んだ件数と同じなら、続きがあるかもしれない */
export function hasMorePage(returned: number, limit: number): boolean {
  return returned > 0 && returned >= limit;
}

/**
 * 次に読む位置。一覧は新しい順なので、読んだあとにアップロードした分だけ後ろにずれ、削除した分だけ前にずれる
 */
export function nextOffset(counts: { fetched: number; uploaded: number; deleted: number }): number {
  return Math.max(0, counts.fetched + counts.uploaded - counts.deleted);
}

/** 続きを後ろに足す。位置がずれて同じ画像が返ってきても、2回並べない */
export function mergeFiles<T extends { name: string }>(current: T[], incoming: T[]): T[] {
  const seen = new Set(current.map((f) => f.name));
  return [...current, ...incoming.filter((f) => !seen.has(f.name))];
}
