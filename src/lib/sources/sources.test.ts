import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/log/analyze";
import type { LogEvent } from "@/lib/log/types";
import { htmlToText, matchPastes } from "./match";
import { classifySource } from "./trust";

describe("参考資料", () => {
  it("出典の種類を分ける", () => {
    expect(classifySource("https://www.mhlw.go.jp/stf/a.html")).toBe("trusted");
    expect(classifySource("https://www.city.oyama.tochigi.lg.jp/x")).toBe("trusted");
    expect(classifySource("https://www3.nhk.or.jp/news/")).toBe("trusted");
    expect(classifySource("https://ja.wikipedia.org/wiki/金木犀")).toBe("wikipedia");
    expect(classifySource("https://note.com/someone/n/abc")).toBe("other");
    expect(classifySource("https://evil-go.jp.example.com/")).toBe("other");
    expect(classifySource("javascript:alert(1)")).toBeNull();
  });

  it("貼り付けた文章が出典の中にあれば、ペーストの注意から外す", () => {
    const quote = "プラスチックごみの排出量は年間約八百万トンにのぼる。";
    const events: LogEvent[] = [
      [0, "s", "pc"],
      [1000, "p", 0, 0, quote + quote, 0],
    ];
    const source = htmlToText(`<html><body><p>${quote}${quote}</p><script>x()</script></body></html>`);
    const m = matchPastes(events, [source]);
    expect(m.citedAt).toEqual([1000]);
    expect(analyze(events).flags.map((f) => f.code)).toContain("paste_large");
    const after = analyze(events, { citedAt: new Set(m.citedAt) }).flags.map((f) => f.code);
    expect(after).not.toContain("paste_large");
    expect(after).not.toContain("paste_ratio");
  });

  it("出典にない文章は見つからない", () => {
    const events: LogEvent[] = [[1000, "p", 0, 0, "どこにも載っていない文章です。", 0]];
    expect(matchPastes(events, ["まったく別のページ"]).citedAt).toEqual([]);
  });
});
