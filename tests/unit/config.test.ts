import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { loadConfig, loadDotEnv } from "../../src/config/index.js";

it("uses defaults and splits ALLOWED_PATHS", () => {
  expect(loadConfig({})).toMatchObject({ adapter: "auto", url: "http://127.0.0.1", timeoutMs: 5000, logLevel: "info" });
  expect(loadConfig({ ALLOWED_PATHS: "" }).allowedPaths).toHaveLength(1);
  expect(loadConfig({ ALLOWED_PATHS: "a; b;" }).allowedPaths).toEqual([resolve("a"), resolve("b")]);
});

it("rejects invalid values", () => {
  expect(() => loadConfig({ VIRTUALDJ_ADAPTER: "other" })).toThrow();
  expect(() => loadConfig({ VIRTUALDJ_TIMEOUT_MS: "1" })).toThrow();
});

it("accepts only a plain HTTP address on this computer", () => {
  for (const [given, url] of [["http://127.0.0.1:8082/", "http://127.0.0.1:8082"], ["http://localhost:8082", "http://localhost:8082"], ["http://[::1]:8082", "http://[::1]:8082"]]) {
    expect(loadConfig({ VIRTUALDJ_URL: given }).url).toBe(url);
  }
  for (const bad of ["http://192.168.1.5:80", "https://127.0.0.1", "http://127.0.0.1.example.com", "http://user:pw@127.0.0.1", "http://127.0.0.1/x", "http://127.0.0.1@example.com", "8082", ""]) {
    expect(() => loadConfig({ VIRTUALDJ_URL: bad }), bad).toThrow();
  }
});

it("lets the client's environment win over .env", () => {
  const dir = mkdtempSync(join(tmpdir(), "env-"));
  try {
    const file = join(dir, ".env");
    writeFileSync(file, "LOG_LEVEL=debug\nVIRTUALDJ_ADAPTER=mock\n");
    const env: NodeJS.ProcessEnv = { LOG_LEVEL: "error" };
    expect(loadDotEnv(env, file)).toBe(file);
    expect(env).toEqual({ LOG_LEVEL: "error", VIRTUALDJ_ADAPTER: "mock" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
