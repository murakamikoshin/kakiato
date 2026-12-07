// アーティファクト版を1つのHTMLにまとめる。使い方: node artifact/build.mjs [アーティファクトURL]
import { build } from "esbuild";
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const url = process.argv[2] ?? "";
mkdirSync(path.join(root, "artifact/dist"), { recursive: true });

execSync(`npx @tailwindcss/cli -i artifact/styles.css -o artifact/dist/app.css --minify`, { cwd: root, stdio: "inherit" });

const res = await build({
  entryPoints: [path.join(root, "artifact/main.tsx")],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2020",
  jsx: "automatic",
  write: false,
  define: { "process.env.NODE_ENV": '"production"', __ARTIFACT_URL__: JSON.stringify(url) },
  alias: { "next/link": path.join(root, "artifact/shims/link.tsx"), "@": path.join(root, "src") },
  legalComments: "none",
});
const js = res.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const css = readFileSync(path.join(root, "artifact/dist/app.css"), "utf8");

const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>カキアト</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&family=Noto+Serif+JP:wght@400;600;700&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<div id="root"><p style="padding:96px 20px;text-align:center;color:#7a8190;font-family:sans-serif">読み込み中</p></div>
<script>${js}</script>
</body>
</html>`;
writeFileSync(path.join(root, "artifact/dist/index.html"), html);
console.log(`built ${(html.length / 1024).toFixed(0)} KB`);
