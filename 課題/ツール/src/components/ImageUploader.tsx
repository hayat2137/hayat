"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { hasMorePage, mergeFiles, nextOffset, PAGE_SIZE } from "@/lib/list";
import { storageErrorMessage } from "@/lib/messages";
import { BUCKET, publicUrlOf, supabase } from "@/lib/supabase";
import { ACCEPT, checkFile, makePath } from "@/lib/upload-rules";
import AuthBar from "./AuthBar";
import CopyButton from "./CopyButton";
import Gallery from "./Gallery";

type StoredFile = { name: string };

// アップロード結果の1行分
type ResultItem = {
  key: string;
  fileName: string;
  status: "uploading" | "done" | "error";
  url?: string;
  message?: string;
};

export default function ImageUploader() {
  const [session, setSession] = useState<Session | null>(null);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [listError, setListError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  // 「もっと見る」を一度でも押したか（押して続きがなかったら「これ以上ありません」と出す）
  const [pagedOnce, setPagedOnce] = useState(false);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [dropHint, setDropHint] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // 「もっと見る」の続きの位置を出すための件数（読んだ件数・その後に上げた件数・消した件数）
  const counts = useRef({ fetched: 0, uploaded: 0, deleted: 0 });

  // ---------- 一覧の取得（最初の100件） ----------
  const loadList = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .list("", { limit: PAGE_SIZE, offset: 0, sortBy: { column: "created_at", order: "desc" } });

    if (error) {
      setListError(storageErrorMessage(error));
      setListState("error");
      return;
    }
    counts.current = { fetched: data.length, uploaded: 0, deleted: 0 };
    // フォルダのプレースホルダー（.emptyFolderPlaceholder）などは除く
    setFiles(data.filter((f) => f.id && !f.name.startsWith(".")).map((f) => ({ name: f.name })));
    setHasMore(hasMorePage(data.length, PAGE_SIZE));
    setMoreError("");
    setPagedOnce(false);
    setListState("ready");
  }, []);

  // ---------- 一覧の続き（もっと見る） ----------
  async function loadMore() {
    if (!supabase) return;
    setLoadingMore(true);
    setMoreError("");
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .list("", { limit: PAGE_SIZE, offset: nextOffset(counts.current), sortBy: { column: "created_at", order: "desc" } });
    setLoadingMore(false);

    if (error) {
      setMoreError(storageErrorMessage(error));
      return;
    }
    counts.current.fetched += data.length;
    setPagedOnce(true);
    setFiles((prev) => mergeFiles(prev, data.filter((f) => f.id && !f.name.startsWith(".")).map((f) => ({ name: f.name }))));
    setHasMore(hasMorePage(data.length, PAGE_SIZE));
  }

  useEffect(() => {
    if (!supabase) return;
    loadList();

    // ログイン状態が変わったら画面を切り替える
    // （このコールバック内で他の Supabase 処理を await すると固まることがあるため、状態の更新だけ行う）
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (!newSession) setResults([]);
    });
    return () => data.subscription.unsubscribe();
  }, [loadList]);

  // ---------- 枠の外に落としたとき ----------
  // 何もしないと、ブラウザが画像そのものを開いて、このページから離れてしまう
  useEffect(() => {
    const hasFiles = (e: globalThis.DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const onWindowDragOver = (e: globalThis.DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onWindowDrop = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      // 枠の中で受け取ったときは、枠の処理が先に preventDefault している
      if (e.defaultPrevented) return;
      e.preventDefault();
      setDropHint("画像は点線の枠の中に落としてください。");
    };
    window.addEventListener("dragover", onWindowDragOver);
    window.addEventListener("drop", onWindowDrop);
    return () => {
      window.removeEventListener("dragover", onWindowDragOver);
      window.removeEventListener("drop", onWindowDrop);
    };
  }, []);

  function reload() {
    setListState("loading");
    loadList();
  }

  // ---------- アップロード ----------
  function updateResult(key: string, patch: Partial<ResultItem>) {
    setResults((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function uploadFiles(selected: File[]) {
    if (!supabase || selected.length === 0) return;
    // アップロードはログイン中だけ（実際の可否は Supabase 側のポリシーで判定される）
    if (!session) {
      alert("画像をアップロードするにはログインしてください。");
      return;
    }

    setResults([]);
    setDropHint("");
    for (const file of selected) {
      const key = crypto.randomUUID();
      setResults((prev) => [...prev, { key, fileName: file.name, status: "uploading" }]);

      // 大きさと中身の形式のチェック（条件外はアップロードしない）
      const check = await checkFile(file);
      if (!check.ok) {
        updateResult(key, { status: "error", message: check.message });
        continue;
      }

      const path = makePath(check.ext);
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: check.contentType });

      if (error) {
        updateResult(key, { status: "error", message: `失敗しました。${storageErrorMessage(error)}` });
        continue;
      }

      updateResult(key, { status: "done", url: publicUrlOf(path) });
      // 成功したらすぐに一覧の先頭へ追加する（全件の再取得を待たない）
      counts.current.uploaded++;
      setFiles((prev) => [{ name: path }, ...prev]);
    }
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragOver(false);
    uploadFiles(Array.from(e.dataTransfer.files));
  }

  // ---------- 削除 ----------
  async function deleteFile(name: string) {
    if (!supabase) return;
    if (!confirm("この画像を削除しますか？\n削除すると元に戻せず、この画像のURLも見られなくなります。")) return;

    setDeleting(name);
    const { data, error } = await supabase.storage.from(BUCKET).remove([name]);
    setDeleting(null);

    // ポリシーで許可されていないと、エラーにならず「0件削除」が返るため件数も確認する
    if (error || !data || data.length === 0) {
      alert(
        `削除できませんでした。${error ? storageErrorMessage(error) : "権限がありません。削除用のSQLを実行したか確認してください"}`,
      );
      return;
    }
    counts.current.deleted++;
    setFiles((prev) => prev.filter((f) => f.name !== name));
  }

  // ---------- 画面 ----------
  if (!supabase) {
    return (
      <p className="text-danger">
        .env に NEXT_PUBLIC_SUPABASE_URL と NEXT_PUBLIC_SUPABASE_ANON_KEY を設定してください（.env.example を参照）。
      </p>
    );
  }

  const statusText =
    listState === "loading"
      ? "読み込み中…"
      : listState === "error"
        ? `一覧の取得に失敗しました。${listError}`
        : files.length
          ? `${files.length} 件（新しい順）`
          : "まだ画像がありません。";

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">画像アップローダー</h1>
        <AuthBar session={session} />
      </header>

      {session ? (
        // ドロップエリア（ログイン中だけ表示。クリックでファイル選択もできる）
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={`block cursor-pointer rounded-xl border-2 border-dashed px-4 py-12 text-center transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent ${
            dragOver ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-muted"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              uploadFiles(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          ここに画像をドラッグ＆ドロップ
          <br />
          <small>またはクリックして選択（JPEG・PNG・WEBP／5MB 未満）</small>
        </label>
      ) : (
        <p className="m-0 rounded-xl border border-line bg-card px-4 py-6 text-center text-muted">
          画像をアップロードするには、右上の「管理者ログイン」からログインしてください。
        </p>
      )}
      {session && dropHint && (
        <p role="status" className="mt-2 text-sm text-danger">
          {dropHint}
        </p>
      )}

      {results.length > 0 && (
        <section className="mt-4 rounded-lg border border-line bg-card px-4 py-3">
          <h2 className="text-lg font-semibold">アップロード結果</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 break-all">
            {results.map((r) => (
              <li key={r.key} className={r.status === "error" ? "text-danger" : undefined}>
                {r.fileName}:{" "}
                {r.status === "uploading" && "アップロード中…"}
                {r.status === "error" && r.message}
                {r.status === "done" && r.url && (
                  <>
                    <a href={r.url} target="_blank" rel="noopener" className="text-accent underline">
                      {r.url}
                    </a>{" "}
                    <CopyButton
                      text={r.url}
                      className="rounded-md border border-line px-2 py-0.5 text-sm hover:border-accent hover:text-accent"
                    />
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">アップロード済み</h2>
          <button
            type="button"
            onClick={reload}
            className="rounded-md border border-line bg-card px-3 py-1 text-sm hover:border-accent hover:text-accent"
          >
            再読み込み
          </button>
        </div>
        <p className={`my-3 text-sm ${listState === "error" ? "text-danger" : "text-muted"}`}>{statusText}</p>
        <Gallery files={files} canDelete={Boolean(session)} deleting={deleting} onDelete={deleteFile} />
        {listState === "ready" && hasMore && (
          <div className="mt-4 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="rounded-md border border-line bg-card px-4 py-2 text-sm hover:border-accent hover:text-accent disabled:opacity-50"
            >
              {loadingMore ? "読み込み中…" : `もっと見る（次の${PAGE_SIZE}件）`}
            </button>
            {moreError && <p className="m-0 text-sm text-danger">{moreError}</p>}
          </div>
        )}
        {listState === "ready" && !hasMore && pagedOnce && (
          <p className="mt-4 text-center text-sm text-muted">これ以上ありません。</p>
        )}
      </section>
    </>
  );
}
