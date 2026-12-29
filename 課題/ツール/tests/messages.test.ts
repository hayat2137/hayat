// エラーの文と一覧の続きの取り方のテスト。npm test で動く（Node.js 標準のテスト）
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFailedText, storageErrorMessage } from "../src/lib/messages.ts";
import { hasMorePage, mergeFiles, nextOffset } from "../src/lib/list.ts";

const TOO_BIG = "画像が大きすぎます（5MB 未満にしてください）";
const BAD_TYPE = "この形式の画像は受け付けていません（JPEG・PNG・WEBP のみ）";
const AUTH = "ログインが切れたか、権限がありません。ログインし直してください";
const OFFLINE = "通信できませんでした。ネットにつながっているか確かめて、もう一度お試しください";

test("大きすぎるときの文（HTTP 413・Supabase の文）", () => {
  assert.equal(storageErrorMessage({ message: "Payload too large", status: 413 }), TOO_BIG);
  assert.equal(storageErrorMessage({ message: "The object exceeded the maximum allowed size", statusCode: "413" }), TOO_BIG);
});

test("形式が違うときの文", () => {
  assert.equal(storageErrorMessage({ message: "mime type image/gif is not supported", status: 400, statusCode: "415" }), BAD_TYPE);
});

test("ログインが切れた・権限がないときの文", () => {
  for (const e of [
    { message: "new row violates row-level security policy", status: 400, statusCode: "403" },
    { message: "jwt expired", status: 400, statusCode: "401" },
    { message: "Unauthorized", status: 401 },
    { message: "Forbidden", status: 403 },
  ]) {
    assert.equal(storageErrorMessage(e), AUTH, e.message);
  }
});

test("番号が 400 でも、文から権限・ログインの問題を見分ける", () => {
  for (const e of [
    { message: "new row violates row-level security policy", status: 400, statusCode: "400" },
    { message: "JWT expired", status: 400 },
    { message: "exp claim timestamp check failed" },
  ]) {
    assert.equal(storageErrorMessage(e), AUTH, e.message);
  }
});

test("通信できないときの文", () => {
  for (const e of [{ name: "StorageUnknownError", message: "Failed to fetch" }, { message: "NetworkError when attempting to fetch resource." }, { message: "Load failed" }]) {
    assert.equal(storageErrorMessage(e), OFFLINE, e.message);
  }
});

test("Supabase 側の不調（500 番台。止まっているプロジェクトの 544 など）の文", () => {
  const down = "Supabase 側が混み合っているか、止まっています。時間をおいて、もう一度お試しください";
  assert.equal(storageErrorMessage({ name: "StorageApiError", message: "The connection to the database timed out", status: 544 }), down);
  assert.equal(storageErrorMessage({ message: "Internal Server Error", status: 500 }), down);
  assert.equal(storageErrorMessage({ message: "Bad Gateway", statusCode: "502" }), down);
});

test("それ以外は、日本語の文に元の文を添える（かっこを二重にしない）", () => {
  assert.equal(storageErrorMessage({ message: "Something odd", status: 400 }), "うまくいきませんでした（詳しくは: Something odd）");
  assert.equal(storageErrorMessage({}), "うまくいきませんでした");
  assert.equal(storageErrorMessage(null), "うまくいきませんでした");
});

test("コピーできなかったときの文", () => {
  assert.equal(copyFailedText, "コピーできませんでした");
});

test("hasMorePage: 返ってきた件数が頼んだ件数と同じなら、続きがあるかもしれない", () => {
  assert.equal(hasMorePage(100, 100), true);
  assert.equal(hasMorePage(99, 100), false);
  assert.equal(hasMorePage(0, 100), false);
});

test("nextOffset: アップロード（先頭に増える）と削除（減る）の分だけ、続きの位置をずらす", () => {
  assert.equal(nextOffset({ fetched: 100, uploaded: 0, deleted: 0 }), 100);
  assert.equal(nextOffset({ fetched: 100, uploaded: 3, deleted: 1 }), 102);
  assert.equal(nextOffset({ fetched: 0, uploaded: 0, deleted: 5 }), 0);
});

test("mergeFiles: 続きを後ろに足し、同じ名前は2回並べない", () => {
  const current = [{ name: "c" }, { name: "b" }];
  assert.deepEqual(mergeFiles(current, [{ name: "b" }, { name: "a" }]), [{ name: "c" }, { name: "b" }, { name: "a" }]);
  assert.deepEqual(mergeFiles([], [{ name: "a" }]), [{ name: "a" }]);
});
