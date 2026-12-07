import { CircleCheck, CircleHelp, CircleX, ExternalLink } from "lucide-react";
import { SOURCE_KIND_LABEL, type SourceKind } from "@/lib/sources/trust";

export interface SourceItem {
  url: string;
  kind: SourceKind;
  status: "matched" | "not_found" | "unreachable";
  chars: number;
  cited: boolean;
  /** 見つかった貼り付けの時刻（再生で色を分ける） */
  at?: number[];
}

function statusText(s: SourceItem): string {
  if (s.status === "unreachable") return "読めませんでした";
  if (s.status === "not_found") return "貼り付けた文章は見つかりませんでした";
  return s.cited ? `引用${s.chars}文字を確認` : `貼り付けた${s.chars}文字が見つかりました（引用としては扱いません）`;
}

/** 書き手が挙げた参考資料と、確かめた結果 */
export function SourceList({ sources }: { sources: SourceItem[] }) {
  return (
    <ul className="space-y-2">
      {sources.map((s) => {
        const Icon = s.cited ? CircleCheck : s.status === "unreachable" ? CircleHelp : CircleX;
        let host = s.url;
        try {
          host = new URL(s.url).host;
        } catch {}
        return (
          <li key={s.url} className="flex gap-2.5 text-sm">
            <Icon size={16} className={`mt-0.5 shrink-0 ${s.cited ? "text-rokusho" : "text-ink-3"}`} aria-hidden="true" />
            <div className="min-w-0">
              <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex max-w-full items-center gap-1 break-all text-ink underline underline-offset-2">
                {host}
                <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
              </a>
              <p className="text-ink-3">
                {SOURCE_KIND_LABEL[s.kind]}・{statusText(s)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
