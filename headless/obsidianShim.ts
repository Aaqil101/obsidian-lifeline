/**
 * The `obsidian` module, for the standalone runner.
 *
 * The CLI bundle aliases `obsidian` here, so the shared engine (`src/`) runs
 * unchanged on plain Node. Only the members the engine actually imports at
 * runtime exist: `requestUrl`, `Notice`, `normalizePath`, `TFile`, `TFolder`.
 * Everything else the engine imports is type-only and erased at build time.
 *
 * Keep this file boring. Any behaviour added here is behaviour the plugin does
 * not have, which makes note output diverge between the two hosts.
 */
/* eslint-disable obsidianmd/no-global-this -- Node has no window; the shim installs one for the engine. */
import { nodeTimers } from '../src/nodeRuntime';
import { TFile, TFolder, normalizeVaultPath } from './fsVault';

/** Node's global object, typed for the two members this shim installs. */
const globals = globalThis as unknown as {
	window?: unknown;
	fetch(input: string, init?: RequestInit): Promise<Response>;
};

export { TFile, TFolder };

/** Obsidian's path normalizer, as the engine uses it. */
export function normalizePath(value: string): string {
	return normalizeVaultPath(value);
}

/** Placeholder for the type-only `App` import in `src/sync.ts`. */
export class App {}

export interface RequestUrlParam {
	url: string;
	method?: string;
	contentType?: string;
	body?: string | ArrayBuffer;
	headers?: Record<string, string>;
	/** Defaults to true, like Obsidian: non-2xx throws. */
	throw?: boolean;
}

export interface RequestUrlResponse {
	status: number;
	headers: Record<string, string>;
	arrayBuffer: ArrayBuffer;
	text: string;
	json: unknown;
}

/** `requestUrl` over Node's global fetch, including the binary path images use. */
export async function requestUrl(request: RequestUrlParam): Promise<RequestUrlResponse> {
	const headers = new Headers(request.headers);
	if (request.contentType) headers.set('content-type', request.contentType);
	const res = await globals.fetch(request.url, {
		method: request.method ?? 'GET',
		headers,
		body: request.body as BodyInit | undefined,
	});
	const arrayBuffer = await res.arrayBuffer();
	const text = new TextDecoder().decode(arrayBuffer);
	const responseHeaders: Record<string, string> = {};
	res.headers.forEach((value, key) => {
		responseHeaders[key.toLowerCase()] = value;
	});
	let json: unknown = null;
	try {
		json = JSON.parse(text);
	} catch {
		json = null;
	}
	if (request.throw !== false && (res.status < 200 || res.status >= 300)) {
		throw new Error(`Request failed, status ${res.status}`);
	}
	return { status: res.status, headers: responseHeaders, arrayBuffer, text, json };
}

type NoticeSink = (message: string) => void;

let noticeSink: NoticeSink | null = null;

/** Let the CLI mirror Notices into its text log. */
export function setNoticeSink(sink: NoticeSink | null): void {
	noticeSink = sink;
}

/**
 * `Notice` to stderr and the runner log. The engine posts Notices for warnings
 * and failures only, and the runner's `sync` call is quiet on success, so this
 * never fires on an ordinary run.
 */
export class Notice {
	constructor(
		readonly message: string,
		readonly timeout?: number,
	) {
		console.error(`Lifeline: ${message}`);
		noticeSink?.(message);
	}
}

// The engine uses `window.setTimeout`/`clearTimeout` for its races and pauses
// (and the poll uses `window.navigator.onLine`). Node has neither, so a minimal
// window is installed before any engine module runs.
if (typeof globals.window === 'undefined') {
	globals.window = {
		setTimeout: (handler: () => void, ms?: number) => nodeTimers.setTimeout(handler, ms),
		clearTimeout: (handle?: unknown) => nodeTimers.clearTimeout(handle),
		navigator: { onLine: true },
	};
}
/* eslint-enable obsidianmd/no-global-this -- End the Node window exception. */
