import { readdirSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";

/** Audio and video files VirtualDJ plays. */
export const TRACK_TYPES = [".aac", ".aif", ".aiff", ".avi", ".flac", ".m4a", ".mkv", ".mov", ".mp3", ".mp4", ".ogg", ".opus", ".wav", ".wma", ".wmv"];

/** Lower case without accents, so "beyonce" finds "Beyoncé" however the disk spells it. */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Tracks below `folder` whose path holds every word of the query. Links are not followed. */
export function findTracks(folder: string, query: string, limit: number): { tracks: { path: string; name: string }[]; total: number } {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const tracks: { path: string; name: string }[] = [];
  let total = 0;
  const folders = [folder];
  while (folders.length) {
    const dir = folders.shift()!;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      if (dir === folder) throw err;
      continue; // a subfolder this user may not read
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) folders.push(path);
      else if (entry.isFile() && TRACK_TYPES.includes(extname(entry.name).toLowerCase())) {
        const text = plain(relative(folder, path));
        if (!words.every((w) => text.includes(w))) continue;
        total++;
        if (tracks.length < limit) tracks.push({ path, name: basename(path, extname(path)) });
      }
    }
  }
  return { tracks, total };
}
