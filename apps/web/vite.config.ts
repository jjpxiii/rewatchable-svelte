import { defineConfig } from "vitest/config";
import { sveltekit } from "@sveltejs/kit/vite";
import { svelteTesting } from "@testing-library/svelte/vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [sveltekit(), svelteTesting(), tailwindcss()],
  test: {
    globals: true,
    environment: "jsdom",
    exclude: ["tests/**", "node_modules/**"],
  },
});
