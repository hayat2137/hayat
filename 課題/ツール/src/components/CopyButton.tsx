"use client";

import { useState } from "react";
import { copyFailedText } from "@/lib/messages";

type Props = {
  text: string;
  className?: string;
};

// URL をクリップボードにコピーし、少しの間「コピーしました」と表示するボタン
// ブラウザが許可しないとき（http のページ・権限がないなど）は「コピーできませんでした」と出す
export default function CopyButton({ text, className = "" }: Props) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    let next: "copied" | "failed" = "copied";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      next = "failed";
    }
    setState(next);
    // 失敗の文は長いので、少し長めに出す
    setTimeout(() => setState("idle"), next === "failed" ? 2500 : 1200);
  }

  return (
    <button type="button" onClick={copy} className={className}>
      {state === "copied" ? "コピーしました" : state === "failed" ? copyFailedText : "URLをコピー"}
    </button>
  );
}
