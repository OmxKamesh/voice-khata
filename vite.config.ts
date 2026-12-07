import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { host: "0.0.0.0", port: 4179 },
  base: process.env.BASE_PATH || "/",
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
