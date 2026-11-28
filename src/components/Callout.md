# Callout.tsx

Pedagogical block: 2 px ink rule on the left, uppercase sans label (semibold),
body (`children`, level 1) in italic serif at deck size. Props: `label`,
`children`, `detail?` (level 2).

When `detail` is given, a text button « Détail » (`aria-expanded`) toggles it.
The detail sits in a `grid-template-rows` 0fr→1fr block (250 ms, CSS only,
disabled under `prefers-reduced-motion`) and is `inert` while collapsed.
Without `detail`, no toggle is rendered. Renders an `aside`.
