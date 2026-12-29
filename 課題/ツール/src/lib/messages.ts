// 画面に出す日本語の文（Supabase のエラーの英語の文を、何をすればよいかがわかる文にする）
// このファイルは Node.js 標準のテストでもそのまま読むので、ほかのファイルを import しない

type StorageErrorLike = { message?: string; name?: string; status?: number; statusCode?: string } | null | undefined;

/** アップロード・削除・一覧の失敗を、日本語の案内にする */
export function storageErrorMessage(error: StorageErrorLike): string {
  const message = error?.message ?? "";
  const status = error?.status;
  const code = error?.statusCode ?? "";

  if (status === 413 || code === "413" || /exceeded the maximum allowed size|payload too large/i.test(message)) {
    return "画像が大きすぎます（5MB 未満にしてください）";
  }
  if (code === "415" || /mime type/i.test(message)) {
    return "この形式の画像は受け付けていません（JPEG・PNG・WEBP のみ）";
  }
  if (status === 401 || status === 403 || code === "401" || code === "403" || /row-level security|jwt|exp"? claim|unauthorized|forbidden/i.test(message)) {
    return "ログインが切れたか、権限がありません。ログインし直してください";
  }
  if (error?.name === "StorageUnknownError" || /failed to fetch|networkerror|load failed/i.test(message)) {
    return "通信できませんでした。ネットにつながっているか確かめて、もう一度お試しください";
  }
  // 500 番台: Supabase 側の不調。無料プランで使われずに止まったプロジェクトは 544（データベースにつながらない）を返す
  if ((status !== undefined && status >= 500) || /^5\d\d$/.test(code)) {
    return "Supabase 側が混み合っているか、止まっています。時間をおいて、もう一度お試しください";
  }
  return message ? `うまくいきませんでした（詳しくは: ${message}）` : "うまくいきませんでした";
}

/** URL をクリップボードにコピーできなかったとき（ブラウザが許可しないときなど） */
export const copyFailedText = "コピーできませんでした";
