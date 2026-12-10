// @ts-nocheck
import { defineConfig } from "typescript-eslint";
export default defineConfig({
  env: {
    node: true,
    es2022: true,
  },
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    lib: ["es2022"],
  },
});