import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* The plugin for older versions of VirtualDJ checks scripts itself, so its lists must match the server's. */
const verbs = (file: string, start: string, end: string) => {
  const text = readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
  const from = text.indexOf(start);
  expect(from, `${start} in ${file}`).toBeGreaterThanOrEqual(0);
  return [...text.slice(from, text.indexOf(end, from)).matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort();
};
const server = (name: string) => verbs("src/virtualdj/script.ts", `${name} = [`, "]");
const plugin = (name: string) => verbs("virtualdj-scripts/allowlist.h", `${name} = {`, "}");

describe("plugin allowlist", () => {
  it.each(["ACTIONS", "QUERIES"])("has the server's %s", (name) => {
    expect(server(name).length).toBeGreaterThan(5);
    expect(plugin(name)).toEqual(server(name));
  });

  it("reads only allowed queries as text", () => {
    for (const verb of plugin("TEXTS")) expect(server("QUERIES")).toContain(verb);
  });
});
