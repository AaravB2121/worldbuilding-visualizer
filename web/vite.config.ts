import { createHash } from "node:crypto";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Folds the built JS and CSS into index.html, so the whole app is one file that
// can be embedded in the server or opened directly from disk. The content policy
// allows only that one script and no outside connections.
function singleFile(): Plugin {
  return {
    name: "single-file",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const html = bundle["index.html"];
      if (html?.type !== "asset") throw new Error("index.html missing from bundle");
      let page = String(html.source);
      for (const [name, item] of Object.entries(bundle)) {
        if (item.type === "chunk") {
          const code = item.code.replace(/<\/script/gi, "<\\/script");
          const hash = createHash("sha256").update(code).digest("base64");
          const policy = [
            "default-src 'none'", `script-src 'sha256-${hash}'`, "style-src 'unsafe-inline'",
            "img-src data: blob:", "font-src data:", "connect-src 'self'", "base-uri 'none'", "form-action 'none'",
          ].join("; ");
          page = page
            .replace(/<script type="module"[^>]*src=[^>]*><\/script>/, "")
            .replace(/<meta charset[^>]*>/i, (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
            .replace("</body>", () => `<script type="module">${code}</script>\n  </body>`);
          delete bundle[name];
        } else if (name.endsWith(".css")) {
          page = page
            .replace(/<link rel="stylesheet"[^>]*>/, "")
            .replace("</head>", () => `<style>${item.source}</style>\n  </head>`);
          delete bundle[name];
        }
      }
      html.source = page;
    },
  };
}

export default defineConfig({
  plugins: [react(), singleFile()],
  server: { port: 5173, proxy: {
    "/api": {
      target: "http://127.0.0.1:4747", changeOrigin: true,
      // The server only accepts writes from its own page; in development Vite serves the page.
      configure: (proxy) => { proxy.on("proxyReq", (req) => req.removeHeader("origin")); },
    },
  } },
  build: { outDir: "dist", assetsInlineLimit: 100_000_000, cssCodeSplit: false, modulePreload: false },
});
