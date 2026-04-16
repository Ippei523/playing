import http from "node:http";
import { buildSnapshot } from "./snapshot.mjs";

export function startServer({ port, provider, theme }) {
  const server = http.createServer((request, response) => {
    if (!request.url || request.url === "/") {
      response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      response.end("token-face server\nGET /snapshot\n");
      return;
    }

    if (request.url.startsWith("/snapshot")) {
      try {
        const snapshot = buildSnapshot(provider, { theme });
        response.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        response.end(JSON.stringify(snapshot, null, 2));
      } catch (error) {
        response.writeHead(500, { "content-type": "application/json; charset=utf-8" });
        response.end(JSON.stringify({ error: error.message }));
      }
      return;
    }

    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("not found");
  });

  server.listen(port, "127.0.0.1");
  return server;
}
