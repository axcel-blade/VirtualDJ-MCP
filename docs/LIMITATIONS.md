# Limitations

- **Not tested in the real VirtualDJ**, on Windows or macOS. The tools follow VirtualDJ's documentation and were tested against a
  simulation of it, so some may behave differently ([TEST_REPORT.md](TEST_REPORT.md)).
- VirtualDJ's Network Control plugin needs VirtualDJ 2023 or later and a Pro license. Without them this server cannot connect.
- It reacts in tenths of a second, not on the beat. Use sync, loops and VirtualDJ's own quantize for timing.
- `search_library` types into VirtualDJ's browser and moves its selection, so it changes what the user sees.
- Tracks cannot be added to the automix list, and playlists cannot be edited.
- Recording uses the file and format chosen in VirtualDJ. This server cannot change them.
- Effects and stems go by VirtualDJ's English names.
- File names that hold a backtick, or both `"` and `'`, cannot be loaded.
- Tool calls run one at a time.
- After a timeout, VirtualDJ may still act on the command. Check before trying again.
- The server uses stdio only, so clients that need a web address cannot connect.
