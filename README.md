# Knowledge Base

[中文](README.zh-CN.md) · [Français](README.fr.md) · [Español](README.es.md)

Knowledge Base is a personal, ChatGPT-oriented knowledge base for turning learning conversations into continuously readable textbook-like notes, examples and interactive solutions. Read like a textbook, explore explanations like a student with a teacher, and accumulate knowledge like a notebook.

Courses offer continuous reading and a complete directory. Notes can embed selected problems; solutions support mathematical derivations, independent alternative methods, and expandable follow-up explanations. ChatGPT can organize, edit and delete material through MCP, with single-round undo. Markdown, LaTeX, code, attachments and private learning records are supported.

Try natural requests such as “Organize what we just discussed into my knowledge base”, “Add this follow-up to the earlier problem”, “Save this solution too”, or “Undo the last change”.

Knowledge Base targets ChatGPT, Codex and ChatGPT Sites, for personal use. Availability depends on account and platform permissions. Other AI clients and hosting environments are not currently supported commitments. DeepSeek review is optional.

## Recent additions

SVG figures now adapt to the reading width: suitable illustrations align with nearby prose, while narrow screens keep a stacked layout. A viewport fix also prevents mathematical models from disappearing when they re-enter view.

Search supports indexed discovery and duplicate checks. Notes and solutions can include validated SVG illustrations and interactive mathematical models that load on demand. The visualization features have been tested in a separate development environment; hosted MCP read/write and multi-user access rejection still require independent verification for each deployment.

Before upgrading an existing database, back up its data and verify migrations 0018–0019 on a copy. See [deployment and upgrade notes](docs/deployment.md).

## Getting started

Requires Node.js 22.13 or later and npm. For local development, run `npm run install:ci`, `npm run db:migrate`, and `npm run dev -- --hostname 127.0.0.1`. Open the displayed loopback address. The local developer identity requires `npm run db:seed`, which also adds sample course material; do not run it on a deployed database. Local development authentication is for loopback only. See [deployment and MCP](docs/deployment.md) before creating a private Site.

The application uses React, TypeScript, Vinext, Drizzle, D1 and R2. Migrations are in `drizzle/`. The bundled Sites Vite plugin retains its own [license](scripts/vite/sites-vite-plugin.LICENSE).

Knowledge Base is licensed under the [MIT License](LICENSE). Third-party components retain their own licenses; see [third-party notices](THIRD_PARTY_NOTICES.md).

The earlier independent snapshot was verified locally for installation, build, empty D1 migrations, startup and basic MCP operations. A separate private Site deployed and owner sign-in succeeded; hosted MCP read/write and access rejection for another user have not been verified. See [deployment](docs/deployment.md).

[Project progress](PROGRESS.md)
