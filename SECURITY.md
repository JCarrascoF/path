# Security Policy

## Reporting a vulnerability

**Do not report security vulnerabilities through public issues or pull requests.**

Report them privately through GitHub Security Advisories:
[github.com/JCarrascoF/path/security/advisories/new](https://github.com/JCarrascoF/path/security/advisories/new)

Please include:

- A description of the issue and its impact
- Steps to reproduce (or a proof of concept)
- Affected versions (if known)

You can expect an acknowledgement within a few days. We will coordinate a fix and disclosure timeline with you.

## Scope

Path is a single-user, self-hosted application. The most relevant surfaces are:

- The HTTP API (including the optional MCP server at `/api/mcp`, which is disabled by default and requires `PATH_MCP_TOKEN`)
- Authentication and authorization boundaries (Path has no multi-user auth by design — single-user deployment)
- Data handling: Markdown/MDX content, attachments and the export/import flows

## What is out of scope

- Issues that only affect a self-hosted deployment with misconfiguration (e.g. a missing `PATH_MCP_TOKEN`, a publicly exposed port without a reverse proxy, default credentials left in place)
- Vulnerabilities in dependencies that are already fixed upstream in a newer release (please open a regular issue or PR instead)
