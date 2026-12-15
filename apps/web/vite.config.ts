import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteTesting } from '@testing-library/svelte/vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
	plugins: [
		sveltekit({
			preprocess: vitePreprocess(),
			adapter: adapter({ strict: true }),
			// App source lives in src/src (relative imports to apps/shared depend on it).
			files: {
				assets: '../../static',
				routes: 'src/src/routes',
				appTemplate: 'src/src/app.html'
			}
		}),
		svelteTesting(),
		tailwindcss()
	],
	test: {
		globals: true,
		environment: 'jsdom',
		exclude: ['tests/**', 'node_modules/**']
	}
});
