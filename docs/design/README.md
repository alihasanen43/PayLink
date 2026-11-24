# Design pack (PlantUML sources)

The brief requires **source files, not screenshots**. All files here are **templates with TODO markers**.
Nothing in them is a final design. Generate drafts with AI, then **correct them yourself** and
document AI errors you fixed in `../prompt-log.md`.

| File | Diagram | Based on brief | Owner | Status |
|---|---|---|---|---|
| use-case-diagram.puml | Use cases | Sec. 3.2 (FR list), actors | TBD | Template |
| domain-class-diagram.puml | Domain classes | Sec. 2.3, 3.1 (modules) | TBD | Template |
| pay-bill-sequence.puml | Pay a bill | Sec. 2.2 | TBD | Template |
| refund-sequence.puml | Refund a failed payment | Sec. 2.5, FR-12 | TBD | Template |
| payment-state-diagram.puml | Payment states | Sec. 2.5 (transition table) | TBD | Template |
| database-erd.puml | ER diagram | Sec. 3.4 (>= 10 tables) | TBD | Template |

Diagrams must be consistent with each other (e.g. class names, states, table names).

## Edit and generate
- **VS Code:** install the *PlantUML* extension, open a `.puml` file, press `Alt+D` to preview (needs Java + Graphviz, or the extension's server).
- **Online:** paste the source into https://www.plantuml.com/plantuml (do not paste anything confidential).
- **CLI (needs Java):** `java -jar plantuml.jar -tpng -o out docs/design/*.puml`
  (the `out/` folder is git-ignored; commit only `.puml` sources).

These commands were not run as part of the setup; verify on your machine.
