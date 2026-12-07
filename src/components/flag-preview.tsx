import { Info, TriangleAlert } from "lucide-react";
import { splitFlags, WRITER_NOTE_MAX } from "@/lib/log/severity";
import type { Flag } from "@/lib/log/types";

/** 公開前の確認画面で、証明書に出るフラグと、書き手のコメント欄を出す */
export function FlagPreview({ flags, note, onNote }: { flags: Flag[]; note: string; onNote: (v: string) => void }) {
  if (!flags.length) return null;
  const { strong, soft } = splitFlags(flags);
  return (
    <div className="mt-4 space-y-3 text-sm">
      {strong.length > 0 && (
        <div className="rounded-md border border-caution/30 bg-caution-soft px-4 py-3">
          <p className="flex items-center gap-2 font-medium text-caution">
            <TriangleAlert size={16} aria-hidden="true" />
            証明書に「確認してほしい点」として出ます
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-ink">
            {strong.map((f) => (
              <li key={f.code}>{f.message}</li>
            ))}
          </ul>
        </div>
      )}
      {soft.length > 0 && (
        <div className="rounded-md border border-line px-4 py-3">
          <p className="flex items-center gap-2 font-medium text-ink-2">
            <Info size={16} aria-hidden="true" />
            証明書の下に「参考」として小さく出ます
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-ink-2">
            {soft.map((f) => (
              <li key={f.code}>{f.message}</li>
            ))}
          </ul>
        </div>
      )}
      <label className="block">
        <span className="font-medium">ひとこと添える（任意）</span>
        <span className="block text-ink-2">理由があれば書いてください。証明書に載ります。</span>
        <textarea
          value={note}
          maxLength={WRITER_NOTE_MAX}
          onChange={(e) => onNote(e.target.value)}
          rows={2}
          placeholder="例：引用部分は資料から貼り付けました"
          className="mt-1.5 w-full rounded-md border border-line-strong bg-sheet px-3 py-2 outline-none focus:border-rokusho"
        />
      </label>
    </div>
  );
}
