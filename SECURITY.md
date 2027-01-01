# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| 0.1.x | Yes |

## Reporting a vulnerability

**Do not open a public issue.** Report privately through
[GitHub security advisories](https://github.com/axcel-blade/VirtualDJ-MCP/security/advisories/new).

Include the affected version or commit, the steps to reproduce it, and the impact.

## Especially in scope

- Loading or listing files outside `ALLOWED_PATHS`
- Sending VirtualDJ a script that is not on the allowlist
- Leaking the plugin password, or sending it to another computer
- Reaching the plugin in `virtualdj-scripts/` without its password, or from another computer
- Tools reporting success for work that did not happen

The security design is in [docs/SECURITY.md](docs/SECURITY.md).
