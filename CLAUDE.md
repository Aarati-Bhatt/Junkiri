@AGENTS.md

## Claude Code notes

- The rules in AGENTS.md apply in full. Each folder's own `AGENTS.md` adds to them.
- Delegate focused work to the agents in `.claude/agents/` (see section 8 of AGENTS.md). Run `privacy-guard` on every change that touches personal data, `apps/public`, `apps/authority`, logs or SMS.
- For Figma work, load the `figma-design-to-code` skill before calling `get_design_context`. The file key is `yyt7wnqUeRzgwLFZS2FM4N`.
