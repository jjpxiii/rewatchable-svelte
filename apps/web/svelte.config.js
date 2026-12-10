import adapter from "@sveltejs/adapter-static";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

export default {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({ strict: true }),
    // App source lives in src/src (relative imports to apps/shared depend on it).
    files: {
      assets: "../../static",
      lib: "src/src/lib",
      routes: "src/src/routes",
      appTemplate: "src/src/app.html",
    },
  },
};
