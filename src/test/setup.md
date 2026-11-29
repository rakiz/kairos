# test/setup.ts

Vitest setup file, loaded before every test file. Registers the
`@testing-library/jest-dom` matchers (e.g. `toBeInTheDocument`) on `expect`.

- `beforeEach`: `localStorage.clear()`, then stubs `globalThis.fetch` with a
  function that THROWS — network access is forbidden in the suite, so any test
  reaching it fails loudly; a test that needs a response replaces the stub
  explicitly (the FX tests inject `fetch` into the store / resolver).
- `afterEach`: `vi.unstubAllGlobals()` restores the original `fetch`, and
  `cleanup()` unmounts the rendered trees explicitly (Vitest globals are
  disabled, so Testing Library's automatic cleanup does not run here).
