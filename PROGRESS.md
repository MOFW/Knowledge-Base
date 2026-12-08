# Project progress

Updated: 2026-12-08

## Current public snapshot

The public source includes continuous course reading, selected examples and solution follow-ups, MCP-assisted content operations and undo, indexed search and import discovery, and on-demand SVG illustrations and interactive mathematical models. The visualization features were tested in a separate development environment before this snapshot.

Local verification covers type checking, lint, production build, MCP operations including SVG and mathematical models, and migrations 0018–0019 on a copy of an existing local database. Hosted MCP read/write and rejection of another user remain unverified for the independent deployment. Existing installations should back up data and test the migrations on a copy before upgrading; see [deployment](docs/deployment.md).

## Further work

- Verify an independent hosted deployment, MCP read/write, and unauthorized-user rejection for this snapshot.
- Continue improving accessibility, visualization, deployment and recovery based on real use.

[Issue #1](https://github.com/MOFW/Knowledge-Base/issues/1) tracks this snapshot. This record is not a release schedule.
