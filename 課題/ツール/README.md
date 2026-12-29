# 画像アップローダー

ドラッグ＆ドロップで画像を Supabase Storage にアップロードし、公開 URL を表示するツール。
アップロード済みの画像はサムネイルで一覧表示する（Next.js + TypeScript + Tailwind CSS + supabase-js）。

## ファイル構成

- `src/app/` … ページ（`page.tsx`）・全体のレイアウト・色の設定（`globals.css`）
- `src/components/` … 画面の部品（`ImageUploader` が本体、`AuthBar` がログイン、`Gallery` が一覧）
- `src/lib/` … Supabase への接続（`supabase.ts`）・アップロード条件（`upload-rules.ts`）・画面に出す日本語の文（`messages.ts`）・一覧の続きの読み方（`list.ts`）
- `tests/` … 判定の部分の自動テスト（Node.js 標準のテスト。`npm test` で動く）
- `supabase-*.sql` … Supabase の SQL Editor で実行する設定

## セットアップ

1. Supabase ダッシュボードの SQL Editor で `supabase-setup.sql` を実行する
2. `.env.example` をコピーして `.env` を作り、Project URL と anon key を入れる
3. 次のコマンドで起動する

```bash
npm install
npm run dev
```

ブラウザで http://localhost:3000 を開く。

## Vercel で公開する場合

- Root Directory：`課題/ツール`
- Framework Preset：**Next.js**
- Environment Variables：`NEXT_PUBLIC_SUPABASE_URL`・`NEXT_PUBLIC_SUPABASE_ANON_KEY`・`NEXT_PUBLIC_SUPABASE_BUCKET`（`.env` と同じ値）

## アップロードできる画像

- 形式：JPEG・PNG・WEBP のみ（ファイルの先頭のバイトで中身を確かめる。名前を `.png` に変えただけのファイルは上げない。拡張子と中身が違うときは、中身の形式で上げる）
- サイズ：5MB 未満（空のファイルも上げない）
- 点線の枠の外に落としても、ブラウザが画像を開いてページから離れることはない

画面でチェックしたうえで、Supabase 側でも同じ制限をかける（SQL Editor で `supabase-limits.sql` を実行）。

## アップロードと削除（ログインした人だけ）

画像のアップロードと削除は、ログインした人だけができる。一覧の表示と画像の閲覧は誰でもできる。
新規登録の画面はなく、アカウントは管理画面で作る。

1. Supabase ダッシュボード → Authentication → Sign In / Providers で **Allow new users to sign up をオフ** にする
2. Authentication → Users → Add user → Create new user で、使う人のメールアドレスとパスワードを登録する（Auto Confirm User にチェック）
3. SQL Editor で `supabase-delete-policy.sql` と `supabase-upload-auth-only.sql` を実行する
4. ツール右上の「管理者ログイン」からログインすると、アップロード欄と各画像の「削除」ボタンが出る

## 一覧

- 新しい順に100件ずつ読む。続きがあるときは、一覧の下の「もっと見る」で次の100件を読む。
- 失敗したときは、大きすぎる・形式が違う・ログインが切れた・通信できない・Supabase 側の不調（無料プランで止まったプロジェクトは 544 を返す）を見分けて、日本語で知らせる。

## テスト

```bash
npm test
```

TypeScript のテストを、Node.js にそのまま読ませて動かす（ライブラリは足していない。Node.js v24.21 で動くことを確かめた）。外には何も送らない。

## 注意

- 一覧と画像の URL は誰でも見られる。見られて困る画像は上げない。
- `.env` は Git に上げない（このフォルダの `.gitignore` で除外済み）。
