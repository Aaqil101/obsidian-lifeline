/**
 * Access tokens for the runner.
 *
 * The plugin keeps its refresh token in Obsidian's keychain. The runner keeps
 * its own in `credentials.dat` (DPAPI). This class is the only place the two
 * meet conceptually: the shared `fetchAccessToken` request, and nothing else.
 */
import { fetchAccessToken } from '../src/oauth';
import { SyncError } from '../src/types';
import { readCredentials, writeCredentials, type StoredCredentials } from './credentials';

interface CachedToken {
	accessToken: string;
	expiresAt: number;
}

export class RunnerAuth {
	private cached: CachedToken | null = null;
	private stored: StoredCredentials | null | undefined;

	constructor(private readonly clientId: string) {}

	private credentials(): StoredCredentials | null {
		if (this.stored === undefined) this.stored = readCredentials();
		return this.stored;
	}

	/** Cheap check for status output. Decryption errors count as not connected. */
	isConnected(): boolean {
		try {
			return this.credentials() !== null;
		} catch {
			return false;
		}
	}

	async getAccessToken(): Promise<string> {
		const cached = this.cached;
		if (cached && cached.expiresAt - 30_000 > Date.now()) return cached.accessToken;
		return await this.refreshAccessToken();
	}

	async refreshAccessToken(): Promise<string> {
		const credentials = this.credentials();
		if (!credentials) {
			throw new SyncError(
				'auth',
				'oauth',
				'Not connected. Run "lifeline-sync login" once in a terminal.',
			);
		}
		const token = await fetchAccessToken({
			clientId: this.clientId,
			clientSecret: credentials.clientSecret,
			refreshToken: credentials.refreshToken,
		});
		// Google may rotate the refresh token on refresh; persist the new one so
		// the next run keeps working.
		if (token.refreshToken) {
			const rotated: StoredCredentials = {
				clientSecret: credentials.clientSecret,
				refreshToken: token.refreshToken,
			};
			writeCredentials(rotated);
			this.stored = rotated;
		}
		this.cached = {
			accessToken: token.accessToken,
			expiresAt: Date.now() + token.expiresIn * 1000,
		};
		return token.accessToken;
	}
}
