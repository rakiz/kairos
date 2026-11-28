# App.tsx

Root component. Holds the active module tab in React state (`useState`, no
router, no URL changes, so no absolute routes that would 404 under the
`/RSU_ESPP/` base). Tab buttons are live; the active one carries
`aria-current="page"`. The content below the tab bar switches with the tab
(placeholder text only, module content comes in Phases 2–3). The
`DisclaimerBanner` stays above all tabs. No props.

Note: the state is not persisted; a page reload resets to the default tab.
The reload requirement is only that it must not 404, which holds because no
URL routing is used.
