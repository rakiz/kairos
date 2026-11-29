# useFxRates.test.tsx

Covers `useFxRates` under `render` with an injected store and `fetch`. StrictMode issues one
request per pair; unmount-before-settle then remount shares one GET; a loaded stale projection
revalidates on mount and a failed refresh is not retried inside the window; a pairs-unchanged
notification does not re-run the request effect. The refresh timer revalidates a provisional
pair and stops once final; a deferred resolution re-renders the subscriber once.
