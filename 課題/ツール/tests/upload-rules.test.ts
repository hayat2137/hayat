// アップロードの条件（形式・大きさ・中身）のテスト。npm test で動く（Node.js 標準のテスト）
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkFile, makePath, MAX_BYTES, sniffImageType } from "../src/lib/upload-rules.ts";

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d];
// "RIFF" + 大きさ（4バイト）+ "WEBP"
const WEBP = [0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];

function file(bytes: number[], name: string, type: string, size?: number): File {
  const body = new Uint8Array(bytes);
  if (size === undefined) return new File([body], name, { type });
  // 大きいファイルは、先頭だけ本物で、残りを 0 で埋める
  const big = new Uint8Array(size);
  big.set(body);
  return new File([big], name, { type });
}

test("sniffImageType: 先頭のバイトで JPEG・PNG・WebP を見分ける", () => {
  assert.equal(sniffImageType(new Uint8Array(JPEG)), "image/jpeg");
  assert.equal(sniffImageType(new Uint8Array(PNG)), "image/png");
  assert.equal(sniffImageType(new Uint8Array(WEBP)), "image/webp");
});

test("sniffImageType: 画像でないもの・短すぎるものは null", () => {
  const gif = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0];
  const wav = [0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]; // RIFF だが WAVE
  const text = [...new TextEncoder().encode("hello world!")];
  for (const bytes of [gif, wav, text, [0xff, 0xd8], []]) {
    assert.equal(sniffImageType(new Uint8Array(bytes)), null);
  }
});

test("checkFile: 中身が画像なら、中身の形式と拡張子で上げる", async () => {
  assert.deepEqual(await checkFile(file(PNG, "a.png", "image/png")), { ok: true, contentType: "image/png", ext: "png" });
  assert.deepEqual(await checkFile(file(WEBP, "a.webp", "image/webp")), { ok: true, contentType: "image/webp", ext: "webp" });
});

test("checkFile: 拡張子と中身が違えば、中身に合わせる（.png だが中身は JPEG）", async () => {
  assert.deepEqual(await checkFile(file(JPEG, "写真 1.png", "image/png")), { ok: true, contentType: "image/jpeg", ext: "jpg" });
});

test("checkFile: 名前と申告の形式が画像でも、中身が画像でなければ上げない", async () => {
  const text = [...new TextEncoder().encode("not an image at all")];
  assert.deepEqual(await checkFile(file(text, "fake.png", "image/png")), {
    ok: false,
    message: "中身が JPEG・PNG・WEBP の画像ではありません",
  });
});

test("checkFile: GIF は受け付けない", async () => {
  const gif = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0];
  const result = await checkFile(file(gif, "a.gif", "image/gif"));
  assert.equal(result.ok, false);
});

test("checkFile: 空のファイルは上げない", async () => {
  assert.deepEqual(await checkFile(file([], "a.png", "image/png")), { ok: false, message: "ファイルが空です" });
});

test("checkFile: 5MB 以上は、中身を読まずに断る（5MB ちょうども断る）", async () => {
  const result = await checkFile(file(PNG, "big.png", "image/png", MAX_BYTES));
  assert.deepEqual(result, { ok: false, message: "サイズが大きすぎます（5.0MB。5MB 未満にしてください）" });
  assert.equal((await checkFile(file(PNG, "ok.png", "image/png", MAX_BYTES - 1))).ok, true);
});

test("makePath: 名前はランダムにし、拡張子は渡したものにする", () => {
  const path = makePath("jpg");
  assert.match(path, /^[0-9a-f-]{36}\.jpg$/);
  assert.notEqual(makePath("jpg"), path);
});
