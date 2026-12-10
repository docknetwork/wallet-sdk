export type EdvEnvironment = 'production' | 'staging';

export type CloudWalletEdvEndpoint = {
  id: EdvEnvironment;
  edvUrl: string;
  authKey: string;
};

// Mainnet API issues credential ids on these hosts and stores the vault on the
// production EDV. Legacy dock.io hosts are the same deployments before the rename.
const PRODUCTION_HOSTS = new Set([
  'creds.truvera.io',
  'creds.dock.io',
  'api.truvera.io',
  'api.dock.io',
]);

/**
 * Staging API credential ids use creds-staging / api-staging.
 * Testnet ids (creds-testnet, api-testnet) are a separate API whose EDV server
 * is not encoded in the host, so they are left for the prod-then-staging fetch.
 */
export function guessEdvEnvironment(
  credentialId?: string | null,
): EdvEnvironment | null {
  if (!credentialId || typeof credentialId !== 'string') {
    return null;
  }

  // Regex rather than URL: React Native's built-in URL does not implement hostname.
  const match = /^https?:\/\/(?:[^/?#@]*@)?([^/?#:]+)/i.exec(credentialId);
  if (!match) {
    return null;
  }
  const hostname = match[1].toLowerCase();

  if (
    hostname.startsWith('creds-staging.') ||
    hostname.startsWith('api-staging.')
  ) {
    return 'staging';
  }

  if (PRODUCTION_HOSTS.has(hostname)) {
    return 'production';
  }

  return null;
}

export function endpointsInFallbackOrder<T extends {id: string}>(
  endpoints: T[],
): T[] {
  const rank = (id: string) =>
    id === 'production' ? 0 : id === 'staging' ? 1 : 2;
  return [...endpoints].sort((a, b) => rank(a.id) - rank(b.id));
}

/**
 * Endpoints to read from, in order.
 * A credential host that names production or staging puts that endpoint first.
 * The remaining endpoints follow as production then staging, because documents
 * written before endpoint routing existed may sit in the other vault.
 * A production build omits the staging endpoint, so staging is never contacted.
 */
export function edvEndpointsForFetch<T extends {id: EdvEnvironment}>(
  credentialId: string | null | undefined,
  endpoints: T[],
): T[] {
  const ordered = endpointsInFallbackOrder(endpoints);
  const guessed = guessEdvEnvironment(credentialId);
  if (!guessed) {
    return ordered;
  }

  return [
    ...ordered.filter(endpoint => endpoint.id === guessed),
    ...ordered.filter(endpoint => endpoint.id !== guessed),
  ];
}

export function edvEndpointForWrite<T extends {id: EdvEnvironment}>(
  credentialId: string | null | undefined,
  endpoints: T[],
): T | undefined {
  return edvEndpointsForFetch(credentialId, endpoints)[0];
}
