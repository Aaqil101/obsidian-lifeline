/**
 * The HTTP and readline slivers the runner's login flow needs, typed without
 * Node's own declarations. See `src/nodeRuntime.ts` for why.
 */
import * as builtinHttp from 'http';
import * as builtinReadline from 'readline/promises';

export interface LoginRequest {
	readonly url?: string;
}

export interface LoginResponse {
	writeHead(status: number, headers?: Record<string, string>): void;
	end(body?: string): void;
}

export interface LoopbackServer {
	close(): void;
	on(event: 'error', handler: (err: Error) => void): void;
	listen(port: number, host: string, callback: () => void): void;
	address(): { port: number } | string | null;
}

export interface HttpFacade {
	createServer(handler: (req: LoginRequest, res: LoginResponse) => void): LoopbackServer;
}

export interface LineReader {
	question(query: string): Promise<string>;
	close(): void;
}

export interface ReadlineFacade {
	createInterface(options: { input: unknown; output: unknown }): LineReader;
}

export const nodeHttp = builtinHttp as unknown as HttpFacade;
export const nodeReadline = builtinReadline as unknown as ReadlineFacade;
