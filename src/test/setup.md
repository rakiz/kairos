# test/setup.ts

Vitest setup file, loaded before every test file. Registers the
`@testing-library/jest-dom` matchers (e.g. `toBeInTheDocument`) on `expect`.
`cleanup()` is called EXPLICITLY in an `afterEach` hook: it is not Testing
Library's automatic cleanup, which does not run here because Vitest globals
are disabled.
