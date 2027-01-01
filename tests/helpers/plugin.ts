import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { MockAdapter } from "../../src/virtualdj/mock-adapter.js";

/** The documented HTTP interface of the Network Control plugin, in front of the simulated VirtualDJ. */
export async function startPlugin(password?: string, build?: string): Promise<{ url: string; server: Server; scripts: string[] }> {
  const vdj = new MockAdapter(build);
  const scripts: string[] = [];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://x");
    const script = url.searchParams.get("script");
    res.setHeader("Content-Type", "text/plain");
    if (password && req.headers.authorization !== `Bearer ${password}`) return void res.writeHead(401).end();
    if (!script) return void res.writeHead(400).end();
    scripts.push(script);
    if (url.pathname === "/execute") res.end(String(await vdj.execute(script)));
    else if (url.pathname === "/query") res.end(await vdj.query(script));
    else res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server, scripts };
}
