# QualificationPanel.tsx

Replaces `QualifiedGrants.tsx` (design-import-completion-ux §7.3). Zone 1 of §6.2, closed by default. With no RSU grant the panel renders nothing (no bulk radio without a grant to answer). The bulk radio
pair « Toutes les attributions sont : Qualifiées / Non qualifiées » sets `manual.isQualified` for EVERY grant; the
per-grant answers sit in a nested closed disclosure. A grant with no answer is shown as "par défaut" and is treated as
not qualified (hypothesis, fiscal). There is no blocking state: the default is applied.
