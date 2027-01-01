import { ToolError } from "../utils/errors.js";
import type { VdjAdapter } from "./adapter.js";

const SETUP = "See docs/INSTALLATION.md#set-up-virtualdj.";

/**
 * Talks to VirtualDJ's official Network Control plugin over HTTP on this computer.
 * https://virtualdj.com/wiki/NetworkControlPlugin.html
 */
export class HttpAdapter implements VdjAdapter {
  readonly source = "virtualdj";

  constructor(
    private readonly baseUrl: string,
    private readonly password: string | undefined,
    private readonly timeoutMs: number,
  ) {}

  async execute(script: string): Promise<boolean> {
    const answer = (await this.request("execute", script)).trim().toLowerCase();
    if (answer === "true" || answer === "false") return answer === "true";
    throw this.notVirtualDJ();
  }

  async query(script: string): Promise<string> {
    return (await this.request("query", script)).replace(/\r?\n$/, "");
  }

  private async request(kind: "execute" | "query", script: string): Promise<string> {
    const url = `${this.baseUrl}/${kind}?script=${encodeURIComponent(script)}`;
    let response: Response;
    let body: string;
    try {
      response = await fetch(url, {
        headers: this.password ? { Authorization: `Bearer ${this.password}` } : {},
        redirect: "manual", // never carry the password or a command to another address
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      body = await response.text();
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") {
        throw new ToolError("BRIDGE_TIMEOUT", `VirtualDJ did not answer within ${this.timeoutMs} ms. It may still act on the command: check before trying again.`);
      }
      throw new ToolError("APP_NOT_RUNNING", `Nothing answers at ${this.baseUrl}. Start VirtualDJ and turn on the Network Control plugin (needs a VirtualDJ Pro license). ${SETUP}`);
    }
    if (response.status === 401 || response.status === 403) {
      throw new ToolError("AUTH_FAILED", `VirtualDJ refused the password. Set VIRTUALDJ_PASSWORD to the one in the Network Control plugin. ${SETUP}`);
    }
    if (/html/i.test(response.headers.get("content-type") ?? "") || /^\s*<(?:!doctype|html)/i.test(body) || (response.status >= 300 && response.status < 400)) {
      throw this.notVirtualDJ();
    }
    if (!response.ok) throw new ToolError("APP_ERROR", `VirtualDJ answered HTTP ${response.status} to: ${script}`);
    return body;
  }

  private notVirtualDJ(): ToolError {
    return new ToolError("NOT_VIRTUALDJ", `Another program answers at ${this.baseUrl}. Choose a free port in the Network Control plugin and set VIRTUALDJ_URL to match. ${SETUP}`);
  }
}
