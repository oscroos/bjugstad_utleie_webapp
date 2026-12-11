import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    clearMocks: true,
    // next-auth imports "next/server" without a file extension, which Node on its
    // own cannot find. Letting the test runner process the package resolves it.
    server: { deps: { inline: ["next-auth"] } },
  },
});
