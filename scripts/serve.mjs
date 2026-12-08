import http from "node:http";
import { readFile } from "node:fs/promises";
import "./build.mjs";
const file = new URL("../outputs/Star-Cluster-Explorer.html", import.meta.url);
const port = Number(process.env.PORT || 4178);
http
  .createServer(async (req, res) => {
    if (
      !["/", "/index.html", "/Star-Cluster-Explorer.html"].includes(
        req.url?.split("?")[0],
      )
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache",
      });
      res.end(body);
    } catch {
      res.writeHead(500);
      res.end("Build unavailable");
    }
  })
  .listen(port, "127.0.0.1", () =>
    console.log("Star Cluster Explorer at http://127.0.0.1:" + port),
  );
