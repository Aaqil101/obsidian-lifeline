import obsidianmd from 'eslint-plugin-obsidianmd';
import globals from 'globals';
import { globalIgnores, defineConfig } from 'eslint/config';

export default defineConfig(
	globalIgnores([
		'node_modules',
		'dist',
		'esbuild.config.mjs',
		'version-bump.mjs',
		'deploy.mjs',
		'scripts',
		'versions.json',
		'main.js',
		'package.json',
		'package-lock.json',
		'tsconfig.json',
	]),
	{
		languageOptions: {
			globals: {
				...globals.browser,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ['eslint.config.mts', 'manifest.json'],
				},
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: ['.json'],
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		// The standalone runner is Node, not Obsidian: Node globals, its own
		// console UI, fetch instead of requestUrl, and globalThis to install the
		// window timers. None of the Obsidian packaging rules apply to it; it is
		// not part of the community plugin release.
		files: ['headless/**/*.ts'],
		languageOptions: {
			globals: {
				...globals.node,
			},
		},
		rules: {
			'obsidianmd/no-global-this': 'off',
			'obsidianmd/rule-custom-message': 'off',
			'obsidianmd/hardcoded-config-path': 'off',
			'obsidianmd/prefer-window-timers': 'off',
			'no-restricted-globals': 'off',
		},
	},
	{
		// The shim installs a window onto Node's global object. Keep the inline
		// exception explicit for this one file instead of the whole runner.
		files: ['headless/obsidianShim.ts'],
		rules: {
			'obsidianmd/no-global-this': 'error',
			'eslint-comments/no-restricted-disable': 'off',
		},
	},
);
