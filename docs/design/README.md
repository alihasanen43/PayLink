# Design pack (Mermaid sources)

The brief requires **source files, not screenshots**, in PlantUML or Mermaid. The team uses **Mermaid**.
Files are Markdown with a ```mermaid block, so GitHub renders them directly in the browser.
Four diagrams are drafted; two are still templates with TODO markers. Generate drafts with AI, then
**correct them yourself** and record AI errors you fixed in `../prompt-log.md`.

| File | Diagram | Based on brief | Owner | Status |
|---|---|---|---|---|
| use-case-diagram.md | Use cases (flowchart style) | Sec. 3.2 (FR list) | TBD | Template |
| domain-class-diagram.md | Domain classes | Sec. 2.3, 3.1 | TBD | Template |
| pay-bill-sequence.md | Pay a bill | Sec. 2.2 | Youssef | Drafted - pending team review |
| refund-sequence.md | Refund a failed payment | Sec. 2.5, FR-12 | Youssef | Drafted - pending team review |
| payment-state-diagram.md | Payment states | Sec. 2.5 | Youssef | Drafted - pending team review |
| database-erd.md | ER diagram | Sec. 3.4 (>= 10 tables) | Youssef | Drafted - pending team review |

Diagrams must be consistent with each other (class names, states, table names).

## Edit and preview
- **GitHub:** open the file; the diagram renders. Use the PR "Files changed" > preview to check before merging.
- **VS Code:** install a Markdown Mermaid preview extension and open the Markdown preview.
- **Online:** https://mermaid.live (do not paste confidential data).
- Mermaid has no native use-case diagram, so that one uses a flowchart.

The four drafted diagrams passed a Mermaid v10 syntax check but have not been reviewed for correctness or consistency with each other. The use-case and domain class diagrams are still templates. Check rendering in GitHub preview.
