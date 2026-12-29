# AGENTS.md: packages/ui

These rules add to the root [AGENTS.md](../../AGENTS.md). Use the `ui-builder` agent for work here.

## Banned patterns

The team rejected these as generic. Do not add them anywhere, in any app:

- Pill-shaped buttons, and buttons with → arrows.
- Pill chips, badges and segmented toggles.
- Numbered section labels such as `01 —— THE PROBLEM`, and mono or uppercase "kicker" lines.
- Big-number stat strips, and numbered lists of principles or features.
- Rounded cards and glassmorphism, and gradient blobs or purple gradients.
- Serif-italic accent words in headlines.
- Giant cropped wordmarks in footers.
- Hamburger menus on the public site.
- Generic UI-kit components (Material, iOS, shadcn defaults) used without restyling to these rules.
- Emoji used as icons.

## Rules

1. **Tokens only.** No hex, rgb or px colour values in components. Spacing and radii come from `--space-*` and `--radius-*`.
2. **Firefly yellow means relief.** `--color-status-received` and the glow are used only for received families, and for the hover or focus state of a Link ring.
3. **Nothing rounded** except fireflies, which are circles, and the phone device frame. Inputs, buttons, panels and cards have square corners.
4. **Both languages.** Every component must lay out correctly with `lang="ne"`: no fixed heights on text containers, and line heights from the Language tokens.
5. **Interaction parity.** Anything revealed on hover must also be revealed on keyboard focus and on tap.
6. **Match Figma, then adapt.**
   - Pull the design with the Figma MCP (`get_design_context`, after loading the `figma-design-to-code` skill).
   - Map it to these tokens and components.
   - Never paste generated code unchanged.
7. **Each component ships with:**
   - a story or demo page in both languages and both themes;
   - a test for its accessible name and role;
   - an entry in the table in `README.md`.
