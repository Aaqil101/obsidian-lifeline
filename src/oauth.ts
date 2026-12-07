/**
 * Google OAuth 2.0 token endpoints, shared by the Obsidian plugin and the
 * standalone Windows runner.
 *
 * These are request helpers only. The caller owns the loopback listener, the
 * browser hand-off, secret storage, and token caching, because those differ
 * between a plugin (keychain, Notice) and a console process (DPAPI, stdout).
 * Sharing the requests is what keeps error messages and refresh-token rotation
 * identical in both places.
 */
import { requestUrl, type RequestUrlResponse } from 'obsidian';
import { asRecord, asString, errorMessage } from './json';
import { SyncError } from './types';

const SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';

/** The OAuth client both hosts authenticate with. */
export interface OAuthClient {
	clientId: string;
	clientSecret: string;
}

export interface TokenResponse {
	access_token?: string;
	expires_in?: number;
	refresh_token?: string;
	error?: string;
	error_description?: string;
}

/** A usable access token plus the rotation and lifetime the caller persists. */
export interface AccessToken {
	accessToken: string;
	/** Present only when Google rotated the refresh token. */
	refreshToken?: string;
	/** Seconds; defaults to an hour when Google omits it. */
	expiresIn: number;
}

/** Authorization URL for the installed-app flow. Always asks for a refresh. */
export function buildAuthUrl(clientId: string, redirectUri: string): string {
	const params = new URLSearchParams({
		client_id: clientId,
		redirect_uri: redirectUri,
		response_type: 'code',
		scope: SCOPE,
		access_type: 'offline',
		prompt: 'consent',
	});
	return `${AUTH_ENDPOINT}?${params.toString()}`;
}

/** Node's fetch hides the TLS/DNS reason in `cause`; surface it when present. */
function networkDetail(err: unknown): string {
	const message = errorMessage(err);
	const cause = (err as { cause?: unknown } | null)?.cause;
	const causeMessage = cause instanceof Error ? cause.message : '';
	return causeMessage && causeMessage !== message ? `${message} (${causeMessage})` : message;
}

/** POST to the token endpoint and narrow the reply. Throws a classified error. */
async function postToken(params: URLSearchParams, resource: string): Promise<TokenResponse> {
	let res: RequestUrlResponse;
	try {
		res = await requestUrl({
			url: TOKEN_ENDPOINT,
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: params.toString(),
			throw: false,
		});
	} catch (err) {
		throw new SyncError('network', resource, `Network error contacting Google: ${networkDetail(err)}`);
	}
	const ok = res.status >= 200 && res.status < 300;
	let json: unknown;
	try {
		json = JSON.parse(res.text);
	} catch {
		throw new SyncError('auth', resource, `Google's token endpoint returned HTTP ${res.status}.`);
	}
	const record = asRecord(json) ?? {};
	const response: TokenResponse = {
		access_token: asString(record.access_token) || undefined,
		expires_in: typeof record.expires_in === 'number' ? record.expires_in : undefined,
		refresh_token: asString(record.refresh_token) || undefined,
		error: asString(record.error) || undefined,
		error_description: asString(record.error_description) || undefined,
	};
	if (!ok && !response.error) {
		throw new SyncError('auth', resource, `Google's token endpoint returned HTTP ${res.status}.`);
	}
	return response;
}

/**
 * Exchange an authorization code for a refresh token. The refresh token is
 * the only piece that survives the flow, so a reply without one is a failure
 * the user has to resolve by revoking access.
 */
export async function exchangeAuthorizationCode(
	client: OAuthClient,
	params: { code: string; redirectUri: string },
): Promise<string> {
	const body = new URLSearchParams({
		code: params.code,
		client_id: client.clientId,
		client_secret: client.clientSecret,
		redirect_uri: params.redirectUri,
		grant_type: 'authorization_code',
	});
	const token = await postToken(body, 'oauth');
	if (!token.refresh_token) {
		throw new SyncError(
			'auth',
			'oauth',
			'Google did not return a refresh token. Revoke access at myaccount.google.com/permissions and try again.',
		);
	}
	return token.refresh_token;
}

/** Trade a stored refresh token for an access token. */
export async function fetchAccessToken(
	client: OAuthClient & { refreshToken: string },
): Promise<AccessToken> {
	const body = new URLSearchParams({
		client_id: client.clientId,
		client_secret: client.clientSecret,
		refresh_token: client.refreshToken,
		grant_type: 'refresh_token',
	});
	const token = await postToken(body, 'oauth');
	if (!token.access_token) {
		const detail = token.error_description ?? token.error ?? 'no access token returned';
		throw new SyncError(
			'auth',
			'oauth',
			`Token refresh failed: ${detail}. Re-authenticate in Lifeline settings.`,
		);
	}
	return {
		accessToken: token.access_token,
		refreshToken: token.refresh_token,
		expiresIn: token.expires_in ?? 3600,
	};
}
