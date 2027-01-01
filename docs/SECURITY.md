# Security

Tool inputs come from an AI model, which may have read untrusted content. The server therefore limits what any call can do.

- It sends only the VDJscript verbs listed in `src/virtualdj/script.ts`, one per request. No tool takes a script from the client, and
  text such as a file name cannot break out of its quotes. Verbs that run programs, change settings, or rename or delete files are not listed.
- It talks only to this computer: `VIRTUALDJ_URL` must be a loopback address, and redirects are not followed.
- The plugin's password travels in a header, never in the address, and is not logged.
- Every input is checked against a schema.
- Music is found and loaded only inside `ALLOWED_PATHS`. Paths that leave it through `..`, links or network shares are refused.
  The server never writes there. `search_library` can show paths from the whole VirtualDJ library.
- Interrupting a playing track, replacing or deleting a cue and starting automix need `confirm: true`. The AI client sets it,
  so let it ask you before it runs such a tool.
- The server uses stdio and opens no network port. The plugin in VirtualDJ does open one: give it a password, and keep it
  out of your router and firewall rules.
- This project's own plugin, for VirtualDJ before 2023, listens on 127.0.0.1 only, needs its password for every request, and
  refuses verbs outside the same list. The password is in `VirtualDJMCP.ini` next to the plugin and in `.env`, readable by programs
  that run as you.
- Results from the mock are labelled as simulated.

To report a vulnerability, follow the [security policy](../SECURITY.md).
