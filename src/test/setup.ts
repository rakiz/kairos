import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

// Vitest runs without globals, so Testing Library's auto-cleanup is not registered; unmount explicitly.
afterEach(() => {
  cleanup();
});

// The default fetch throws so that any test reaching the network fails loudly; tests needing a
// response replace it explicitly. Network access is forbidden in the suite (D7, FX design §8).
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", () => {
    throw new Error("réseau interdit dans les tests : stubber fetch explicitement");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
