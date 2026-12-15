import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { Readable } from "stream";
import { componentTagger } from "lovable-tagger";

function localStreamProxyPlugin(): Plugin {
  return {
    name: "local-stream-proxy",
    configureServer(server) {
      server.middlewares.use("/__local-proxy", async (req, res) => {
        const controller = new AbortController();
        res.on("close", () => controller.abort());
        try {
          const reqUrl = new URL(req.url || "/", "http://localhost");
          const targetUrl = reqUrl.searchParams.get("url") || "";
          const referer = reqUrl.searchParams.get("ref") || "";
          if (!/^https?:\/\//i.test(targetUrl)) {
            res.statusCode = 400;
            res.end("Invalid url");
            return;
          }
          const headers: Record<string, string> = {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          };
          if (referer) headers["Referer"] = referer;
          if (req.headers.range) headers["Range"] = String(req.headers.range);

          const upstream = await fetch(targetUrl, { headers, signal: controller.signal });
          res.statusCode = upstream.status;
          res.setHeader("Access-Control-Allow-Origin", "*");
          for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) {
            const val = upstream.headers.get(h);
            if (val) res.setHeader(h, val);
          }
          if (!upstream.body) {
            res.end();
            return;
          }
          const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
          nodeStream.on("error", () => {
            if (!res.writableEnded) res.end();
          });
          nodeStream.pipe(res);
        } catch (err) {
          if (controller.signal.aborted || res.writableEnded) return;
          res.statusCode = 502;
          res.end(err instanceof Error ? err.message : "Proxy error");
        }
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 5173,
  },
  plugins: [
    react(),
    mode === "development" && localStreamProxyPlugin(),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
