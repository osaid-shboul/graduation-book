// Production build, run once while the Docker image is built (see Dockerfile). It never touches your own files:
// it works on the copy of public/ inside the image.
//
// Why: a phone on a slow connection paid for every small file separately (seven stylesheets and a dozen
// JavaScript modules, each asked for in turn), downloaded them uncompressed, and checked each one again on every
// visit. This makes, per page, ONE stylesheet and ONE script entry (plus shared chunks), with the content hash in
// the name so the browser can keep them for a year, and stores Brotli/gzip copies next to every text file so the
// server sends them compressed without spending CPU on each request.
import {build, transform} from "esbuild";
import {createHash} from "node:crypto";
import {readFileSync, writeFileSync, readdirSync, statSync, rmSync, mkdirSync, existsSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import zlib from "node:zlib";

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(process.argv[2] || path.join(here, "..", "public"));
const OUT = path.join(PUBLIC, "build");
const hash = buf => createHash("sha256").update(buf).digest("base64url").slice(0, 10);
const walk = dir => readdirSync(dir, {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const webPath = file => "/" + path.relative(PUBLIC, file).split(path.sep).join("/");

rmSync(OUT, {recursive: true, force: true});
mkdirSync(OUT, {recursive: true});

// 1) Every picture and font gets a version stamp from its content: url("/assets/x.webp?v=ab12cd34ef").
//    A changed file gets a new stamp, so browsers may keep these for a year without ever showing an old one.
const assetVersion = new Map();
for (const file of walk(path.join(PUBLIC, "assets"))) assetVersion.set(webPath(file), hash(readFileSync(file)));
const versionCss = css => css.replace(/url\(\s*(["']?)(\/assets\/[^"')?#]+)\1\s*\)/g, (all, q, p) =>
  assetVersion.has(p) ? "url(" + q + p + "?v=" + assetVersion.get(p) + q + ")" : all);

// 2) The pages, their stylesheets (in order) and their entry script.
const pages = readdirSync(PUBLIC).filter(f => f.endsWith(".html"));
const linkRe = /<link\b[^>]*\brel="stylesheet"[^>]*>/g;
const preloadTagRe = /<link\b[^>]*\brel="preload"[^>]*>/g;
const scriptRe = /<script type="module" src="([^"]+)"><\/script>/;
const abs = href => "/" + href.replace(/^\.?\//, "");
const entries = {};
for (const page of pages) {
  const m = readFileSync(path.join(PUBLIC, page), "utf8").match(scriptRe);
  if (m && m[1].startsWith("/build/")) throw new Error(page + " was already built: run this on a fresh copy of public/ (the Docker build always does)");
  if (m) entries[path.basename(abs(m[1]), ".js")] = path.join(PUBLIC, abs(m[1]));
}

// 3) JavaScript: one bundle per page, shared code split into chunks, minified.
const result = await build({
  entryPoints: entries, bundle: true, splitting: true, format: "esm", minify: true,
  target: "es2020", outdir: OUT, entryNames: "[name].[hash]", chunkNames: "chunk.[hash]",
  metafile: true, legalComments: "none", charset: "utf8", logLevel: "warning",
});
const outputs = result.metafile.outputs;
const entryOut = {};
for (const [file, info] of Object.entries(outputs)) {
  if (!info.entryPoint) continue;
  const name = path.basename(info.entryPoint, ".js");
  entryOut[name] = {file: webPath(path.resolve(file)), preload: info.imports.filter(i => i.kind === "import-statement").map(i => webPath(path.resolve(i.path)))};
}

// 4) Fonts every reader sees straight away (the book's body text and the graduate's name), fetched with the page.
const fontPreloads = ["/assets/fonts/amiri-arabic.woff2"]
  .filter(p => assetVersion.has(p))
  .map(p => ({
    path: p,
    tag: '<link rel="preload" as="font" type="font/woff2" href="' + p + "?v=" + assetVersion.get(p) + '" crossorigin>',
  }));
const hasPreload = (doc, assetPath) => {
  for (const [tag] of doc.matchAll(preloadTagRe)) {
    const href = tag.match(/\bhref="([^"?#]+)/)?.[1];
    if (href === assetPath) return true;
  }
  return false;
};

// 5) Rewrite each page: one stylesheet, one script, and early fetches for what the first screen needs.
const cssCache = new Map();
for (const page of pages) {
  const file = path.join(PUBLIC, page);
  let html = readFileSync(file, "utf8");
  const sheets = [...html.matchAll(linkRe)];
  if (sheets.length) {
    const css = sheets.map(m => {
      const href = m[0].match(/\bhref="([^"]+)"/)?.[1];
      if (!href) return "";
      const media = m[0].match(/\bmedia="([^"]+)"/)?.[1]?.trim();
      const body = versionCss(readFileSync(path.join(PUBLIC, abs(href)), "utf8"));
      return media && media.toLowerCase() !== "all" ? `@media ${media}{\n${body}\n}` : body;
    }).join("\n");
    let out = cssCache.get(css);
    if (!out) {
      const min = (await transform(css, {loader: "css", minify: true, charset: "utf8", logLevel: "warning"})).code;
      out = "/build/" + page.replace(/\.html$/, "") + "." + hash(min) + ".css";
      writeFileSync(path.join(PUBLIC, out), min);
      cssCache.set(css, out);
    }
    let first = true;
    html = html.replace(linkRe, () => { if (!first) return ""; first = false; return '<link rel="stylesheet" href="' + out + '">'; });
  }
  // Keep any existing font preload tags aligned with version-stamped CSS @font-face URLs.
  html = html.replace(preloadTagRe, tag =>
    /\bas="font"/.test(tag)
      ? tag.replace(/\bhref="(\/assets\/[^"?#]+)"/, (all, p) => assetVersion.has(p) ? 'href="' + p + "?v=" + assetVersion.get(p) + '"' : all)
      : tag
  );
  const m = html.match(scriptRe);
  if (m) {
    const e = entryOut[path.basename(abs(m[1]), ".js")];
    html = html.replace(scriptRe, '<script type="module" src="' + e.file + '"></script>');
    const earlyFont = page === "book.html" || page === "landing.html"
      ? fontPreloads.filter(f => !hasPreload(html, f.path)).map(f => f.tag).join("")
      : "";
    const earlyHero = page === "landing.html" && !hasPreload(html, "/assets/graduate.webp")
      ? '<link rel="preload" as="image" href="/assets/graduate.webp" fetchpriority="high">'
      : "";
    const early = e.preload.map(p => '<link rel="modulepreload" href="' + p + '">').join("") + earlyFont + earlyHero;
    html = html.replace("</head>", early + "</head>");
  }
  writeFileSync(file, html);
}

// 6) Compressed copies next to every text file (the server picks the one the browser accepts).
const compressible = /\.(html|css|js|mjs|json|svg|txt|webmanifest)$/;
let raw = 0, packed = 0;
for (const f of walk(PUBLIC)) {
  if (!compressible.test(f)) continue;
  const buf = readFileSync(f);
  if (buf.length < 1024) continue;
  const big = buf.length > 1_000_000; // the OCR engine files: still good, much faster to build
  const br = zlib.brotliCompressSync(buf, {params: {[zlib.constants.BROTLI_PARAM_QUALITY]: big ? 9 : 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length}});
  const gz = zlib.gzipSync(buf, {level: 9});
  if (br.length < buf.length * 0.95) writeFileSync(f + ".br", br);
  if (gz.length < buf.length * 0.95) writeFileSync(f + ".gz", gz);
  raw += buf.length; packed += br.length;
}

const sizes = Object.values(entryOut).map(e => e.file);
console.log("build: " + pages.length + " pages, entries " + sizes.join(", "));
console.log("build: text files " + Math.round(raw / 1024) + " KB -> " + Math.round(packed / 1024) + " KB with brotli");
if (!existsSync(path.join(OUT))) throw new Error("build output missing");
