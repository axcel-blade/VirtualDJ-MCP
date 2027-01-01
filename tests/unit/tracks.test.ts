import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { findTracks } from "../../src/utils/tracks.js";

it("finds tracks by words in any order, ignoring case and accents", () => {
  const dir = mkdtempSync(join(tmpdir(), "tracks-"));
  try {
    mkdirSync(join(dir, "Beyoncé", "Live"), { recursive: true });
    for (const f of ["Beyoncé/01 Halo.mp3", "Beyoncé/Live/Halo.FLAC", "Beyoncé/cover.jpg", "Other.m4a"]) writeFileSync(join(dir, f), "");
    expect(findTracks(dir, "halo BEYONCE", 10)).toEqual({
      total: 2, tracks: [{ path: join(dir, "Beyoncé", "01 Halo.mp3"), name: "01 Halo" }, { path: join(dir, "Beyoncé", "Live", "Halo.FLAC"), name: "Halo" }],
    });
    expect(findTracks(dir, "", 1)).toMatchObject({ total: 3, tracks: [{ name: "Other" }] });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
