/**
 * Regenerate the installer wizard artwork.
 *
 * Writes transparent PNGs consumed by installer/lifeline-sync.iss:
 *
 * - wizard-back-light.png / wizard-back-dark.png -> WizardBackImageFile /
 *   WizardBackImageFileDynamicDark: the Lifeline mark watermarked on the
 *   wizard pages. The light variant keeps the original dark waveform; the
 *   dark variant recolors the waveform so it stays visible on #282828. The
 *   wizard paints WizardBackColor underneath, so these stay transparent.
 * - wizard-small.png -> WizardSmallImageFile: the same mark at full opacity.
 *
 * Back canvases are 1988x1440, exactly 497:360 x4, the aspect ratio Inno
 * Setup keeps for the wizard-back area, so every DPI only downscales.
 *
 * Rendered with the Edge/Chrome headless screenshotter, so no npm or Python
 * packages are needed. Set EDGE to a Chromium executable to override.
 *
 * Usage: node scripts/generate-wizard-images.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'installer');
const svg = readFileSync(path.join(root, 'assets', 'yt_lifeline.svg'), 'utf8');

// The SVG viewBox is 462.18 x 323.76, so a 640px-wide mark is ~448px tall.
const LOGO_WIDTH = 640;
const LOGO_HEIGHT = Math.round((LOGO_WIDTH * 323.76) / 462.18);
const CANVAS = { width: 1988, height: 1440 };
const SMALL = 240;

const VARIANTS = [
	{
		file: 'wizard-back-light.png',
		width: CANVAS.width,
		height: CANVAS.height,
		logoWidth: LOGO_WIDTH,
		logoHeight: LOGO_HEIGHT,
		opacity: 0.22,
		waveform: '',
	},
	{
		file: 'wizard-back-dark.png',
		width: CANVAS.width,
		height: CANVAS.height,
		logoWidth: LOGO_WIDTH,
		logoHeight: LOGO_HEIGHT,
		opacity: 0.2,
		waveform: '#e8e8e8',
	},
	{
		file: 'wizard-small.png',
		width: SMALL,
		height: SMALL,
		logoWidth: SMALL,
		logoHeight: Math.round((SMALL * LOGO_HEIGHT) / LOGO_WIDTH),
		opacity: 1,
		waveform: '',
	},
];

const edge = [
	process.env.EDGE,
	'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
	'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
	'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
	'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].find((candidate) => candidate && existsSync(candidate));

if (!edge) {
	console.error('Edge or Chrome not found, so the wizard images were not generated.');
	process.exit(1);
}

const work = path.join(os.tmpdir(), 'lifeline-wizard');
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

try {
	for (const variant of VARIANTS) {
		const left = Math.round((variant.width - variant.logoWidth) / 2);
		const top = Math.round((variant.height - variant.logoHeight) / 2);
		const override = variant.waveform
			? `</defs><style>.cls-2 { fill: ${variant.waveform}; }</style>`
			: '</defs>';
		const html = `<!doctype html><html><head><meta charset="utf-8"><style>
html, body { margin: 0; padding: 0; background: transparent; overflow: hidden;
  width: ${variant.width}px; height: ${variant.height}px; }
svg { position: absolute; left: ${left}px; top: ${top}px;
  width: ${variant.logoWidth}px; height: ${variant.logoHeight}px; opacity: ${variant.opacity}; }
</style></head><body>
${svg.replace('</defs>', override)}
</body></html>`;

		const page = path.join(work, `${variant.file}.html`);
		writeFileSync(page, html, 'utf8');

		execFileSync(
			edge,
			[
				'--headless=new',
				'--disable-gpu',
				'--hide-scrollbars',
				'--no-first-run',
				`--user-data-dir=${path.join(work, 'profile')}`,
				`--window-size=${variant.width},${variant.height}`,
				'--default-background-color=00000000',
				`--screenshot=${path.join(output, variant.file)}`,
				`file:///${page.replace(/\\/g, '/')}`,
			],
			{ stdio: 'ignore' },
		);

		const out = path.join(output, variant.file);
		if (!existsSync(out)) {
			throw new Error(`The screenshot for ${variant.file} was not written.`);
		}
		console.log(`${variant.file} ${(statSync(out).size / 1000).toFixed(0)} KB`);
	}
} finally {
	rmSync(work, { recursive: true, force: true });
}
