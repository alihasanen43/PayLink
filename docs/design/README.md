# Design pack (Mermaid sources)

The brief requires **source files, not screenshots**. All files here are **templates with TODO markers**.
Nothing in them is a final design. Generate drafts with AI, then **correct them yourself** and
document AI errors you fixed in `../prompt-log.md`.

| File | Diagram | Based on brief | Owner | Status |
|---|---|---|---|---|
| use-case-diagram.puml | Use cases | Sec. 3.2 (FR list), actors | TBD | Template |
| domain-class-diagram.puml | Domain classes | Sec. 2.3, 3.1 (modules) | TBD | Template |
| pay-a-bill-sequence.mmd | Pay a bill | Sec. 2.2 | TBD | Template |
| refund-failed-payment-sequence.mmd | Refund a failed payment | Sec. 2.5, FR-12 | TBD | Template |
| payment-state-lifecycle.mmd | Payment states | Sec. 2.5 (transition table) | TBD | Template |
| paylink-database-er.mmd | ER diagram | Sec. 3.4 (>= 10 tables) | TBD | Template |

Diagrams must be consistent with each other (e.g. class names, states, table names).
## Edit and generate

- **VS Code:** Install a *Mermaid Preview* extension, open a `.mmd` or `.mermaid` file, and use the extension's preview command or preview button to view the diagram while editing. You can also preview Mermaid code blocks inside Markdown files.

- **Online:** Paste the source code into [https://mermaid.live](https://mermaid.live) to edit and preview the diagram. Do not paste anything confidential.

- **CLI (needs Node.js + npm):** Install Mermaid CLI using:

  ```bash
  npm install -g @mermaid-js/mermaid-cli
  ```

  Generate an SVG or PNG from a Mermaid file:

  ```bash
  mmdc -i docs/design/diagram.mmd -o out/diagram.svg
  ```

  Create the `out/` folder before running the command. Repeat for other diagrams as needed.

  The `out/` folder is git-ignored. Commit only the `.mmd` source files.
These commands were not run as part of the setup; verify on your machine.
