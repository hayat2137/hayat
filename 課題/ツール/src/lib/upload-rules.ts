// アップロードできる画像の条件（Supabase 側のバケット設定 supabase-limits.sql と合わせること）
// このファイルは Node.js 標準のテストでもそのまま読むので、ほかのファイルを import しない
export const MAX_BYTES = 5 * 1024 * 1024; // 5MB 以上は弾く

export const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

// ファイル選択画面で JPEG・PNG・WEBP だけを出すための値
export const ACCEPT = Object.keys(ALLOWED_TYPES).join(",");

/** 形式を見分けるのに読む、先頭のバイト数（WebP は12バイト目まで要る） */
const SNIFF_BYTES = 12;

const startsWith = (bytes: Uint8Array, sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b);

/**
 * ファイルの先頭のバイトから、本当の形式を見分ける（JPEG・PNG・WebP 以外は null）。
 * ブラウザが知らせる形式は拡張子から決まるので、名前を変えただけのファイルを見分けられない
 */
export function sniffImageType(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  // "RIFF" + 大きさ（4バイト）+ "WEBP"
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

export type CheckResult = { ok: true; contentType: string; ext: string } | { ok: false; message: string };

/**
 * 上げてよいかを確かめる。大きさを見てから、先頭のバイトで中身の形式を確かめる。
 * 上げるときの形式と拡張子は、名前や申告ではなく中身から決める
 */
export async function checkFile(file: Blob): Promise<CheckResult> {
  if (file.size === 0) return { ok: false, message: "ファイルが空です" };
  if (file.size >= MAX_BYTES) {
    const mb = (file.size / 1024 / 1024).toFixed(1);
    return { ok: false, message: `サイズが大きすぎます（${mb}MB。5MB 未満にしてください）` };
  }
  const head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  const contentType = sniffImageType(head);
  if (!contentType) return { ok: false, message: "中身が JPEG・PNG・WEBP の画像ではありません" };
  return { ok: true, contentType, ext: ALLOWED_TYPES[contentType] };
}

// 日本語や空白を含むファイル名は Storage でエラーになることがあるため、ランダムな名前に置き換える
// 拡張子はファイル名ではなく、中身から決めた形式のものを付ける
export function makePath(ext: string): string {
  return `${crypto.randomUUID()}.${ext}`;
}
