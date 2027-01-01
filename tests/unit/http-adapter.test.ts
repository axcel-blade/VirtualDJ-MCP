import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { HttpAdapter } from "../../src/virtualdj/http-adapter.js";

describe("HttpAdapter", () => {
  let server: Server | undefined;
  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
  });

  async function serve(handler: RequestListener, password?: string, timeoutMs = 2000): Promise<HttpAdapter> {
    server = createServer(handler);
    await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
    return new HttpAdapter(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, password, timeoutMs);
  }

  it("encodes the script and keeps the password out of the URL", async () => {
    let seen: unknown[] = [];
    const vdj = await serve((req, res) => {
      seen = [req.method, req.url, new URL(req.url!, "http://x").searchParams.get("script"), req.headers.authorization];
      res.end("true");
    }, "s&cret");
    const script = 'deck 1 load "C:\\Müller & Co\\100% +1.mp3"';
    expect(await vdj.execute(script)).toBe(true);
    expect(seen).toEqual(["GET", `/execute?script=${encodeURIComponent(script)}`, script, "Bearer s&cret"]);
  });

  it("returns false when VirtualDJ refuses, and text without its final line break", async () => {
    const vdj = await serve((req, res) => res.end(req.url!.startsWith("/execute") ? "false" : " Título \r\n"));
    expect(await vdj.execute("play")).toBe(false);
    expect(await vdj.query("get_title")).toBe(" Título ");
  });

  it.each([
    ["AUTH_FAILED", 401, {}, ""],
    ["APP_ERROR", 500, {}, ""],
    ["NOT_VIRTUALDJ", 404, { "Content-Type": "text/html" }, "<html>"],
    ["NOT_VIRTUALDJ", 200, {}, "<!DOCTYPE html>"],
    ["NOT_VIRTUALDJ", 302, { Location: "http://example.com/" }, ""],
    ["NOT_VIRTUALDJ", 200, {}, "It works!"],
  ])("reports %s for HTTP %i", async (code, status, headers, body) => {
    const vdj = await serve((_, res) => res.writeHead(status, headers).end(body));
    await expect(vdj.execute("play")).rejects.toMatchObject({ code });
  });

  it("reports a timeout and a closed port", async () => {
    const slow = await serve(() => undefined, undefined, 50);
    await expect(slow.query("get_title")).rejects.toMatchObject({ code: "BRIDGE_TIMEOUT" });
    server!.closeAllConnections();
    await new Promise((r) => server!.close(r));
    await expect(slow.query("get_title")).rejects.toMatchObject({ code: "APP_NOT_RUNNING" });
  });
});
