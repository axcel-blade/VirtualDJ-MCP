# Limitations

- Tested only in VirtualDJ 2018 on Windows, through this project's own plugin. **VirtualDJ 2023 and later, its Network Control plugin and
  macOS are not tested**: for those the tools follow VirtualDJ's documentation and a simulation ([TEST_REPORT.md](TEST_REPORT.md)).
- VirtualDJ's Network Control plugin needs VirtualDJ 2023 or later and a Pro license. Older versions need
  [this project's plugin](INSTALLATION.md#virtualdj-before-2023), which is for Windows only and must be compiled.
- VirtualDJ before 2021 has no stems. VirtualDJ 2018 shows only the next automix track, and not the size of the list.
- It reacts in tenths of a second, not on the beat. Use sync, loops and VirtualDJ's own quantize for timing.
- `search_library` types into VirtualDJ's browser and moves its selection, so it changes what the user sees.
- Tracks cannot be added to the automix list, and playlists cannot be edited.
- Recording uses the file and format chosen in VirtualDJ. This server cannot change them. Choose a file once in VirtualDJ's Record
  settings. Without one VirtualDJ opens a save window, and the tool fails.
- Effects and stems go by VirtualDJ's English names.
- File names that hold a backtick, or both `"` and `'`, cannot be loaded.
- Tool calls run one at a time.
- After a timeout, VirtualDJ may still act on the command. Check before trying again.
- The server uses stdio only, so clients that need a web address cannot connect.
