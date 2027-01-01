import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { z } from "zod";

/** The plugin speaks plain HTTP, so the password and commands must not leave this computer. */
function localUrl(value: string, ctx: z.RefinementCtx): string {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  const local = url?.protocol === "http:" && /^(?:localhost|127(?:\.\d+){3}|\[::1\])$/.test(url.hostname);
  if (!local || url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "VIRTUALDJ_URL must look like http://127.0.0.1:8082, on this computer" });
    return z.NEVER;
  }
  return url.origin;
}

const EnvSchema = z.object({
  VIRTUALDJ_ADAPTER: z.enum(["auto", "mock"]).default("auto"),
  VIRTUALDJ_URL: z.string().default("http://127.0.0.1:80").transform(localUrl),
  VIRTUALDJ_PASSWORD: z.string().optional(),
  VIRTUALDJ_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(5000),
  ALLOWED_PATHS: z.string().optional(),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  LOG_DIR: z.string().default("logs"),
});

export interface AppConfig {
  adapter: "auto" | "mock";
  url: string;
  password: string | undefined;
  timeoutMs: number;
  allowedPaths: string[];
  logLevel: string;
  logDir: string;
}

export const PROJECT_ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));

/** Fill variables that are not set yet from <project>/.env. Returns the file that was loaded, if any. */
export function loadDotEnv(env: NodeJS.ProcessEnv = process.env, file = join(PROJECT_ROOT, ".env")): string | undefined {
  if (!existsSync(file)) return undefined;
  for (const [key, value] of Object.entries(parseEnv(readFileSync(file, "utf8")))) env[key] ??= value;
  return file;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.parse(env);
  const paths = (parsed.ALLOWED_PATHS ?? "").split(";").map((p) => p.trim()).filter(Boolean);
  return {
    adapter: parsed.VIRTUALDJ_ADAPTER,
    url: parsed.VIRTUALDJ_URL,
    password: parsed.VIRTUALDJ_PASSWORD || undefined,
    timeoutMs: parsed.VIRTUALDJ_TIMEOUT_MS,
    allowedPaths: paths.length ? paths.map((p) => resolve(p)) : [join(homedir(), "Music")],
    logLevel: parsed.LOG_LEVEL,
    logDir: resolve(PROJECT_ROOT, parsed.LOG_DIR),
  };
}
