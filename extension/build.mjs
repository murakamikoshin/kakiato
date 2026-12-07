// 拡張機能をビルドする。使い方: node extension/build.mjs  → extension/dist を Chrome の「パッケージ化されていない拡張機能」で読み込む
import { build } from "esbuild";
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const ext = path.join(root, "extension");
const out = path.join(ext, "dist");
mkdirSync(out, { recursive: true });

execSync(`npx @tailwindcss/cli -i extension/src/styles.css -o extension/dist/ui.css --minify`, { cwd: root, stdio: "inherit" });

const common = {
  bundle: true,
  minify: true,
  format: "iife",
  target: "chrome110",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  alias: { "next/link": path.join(ext, "src/link-shim.tsx"), "@": path.join(root, "src") },
  loader: { ".css": "empty" },
  legalComments: "none",
  outdir: out,
};
await build({ ...common, entryPoints: { content: path.join(ext, "src/content.ts"), background: path.join(ext, "src/background.ts") } });
await build({ ...common, entryPoints: { popup: path.join(ext, "src/popup.tsx"), viewer: path.join(ext, "src/viewer.tsx") } });

const page = (name, title, body = "") => `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&family=Noto+Serif+JP:wght@400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="ui.css"></head>
<body${body}><div id="root"></div><script src="${name}.js"></script></body></html>`;
writeFileSync(path.join(out, "popup.html"), page("popup", "カキアト"));
writeFileSync(path.join(out, "viewer.html"), page("viewer", "カキアト 証明書"));
cpSync(path.join(ext, "manifest.json"), path.join(out, "manifest.json"));
if (existsSync(path.join(ext, "icons"))) cpSync(path.join(ext, "icons"), path.join(out, "icons"), { recursive: true });
console.log("built extension/dist");
