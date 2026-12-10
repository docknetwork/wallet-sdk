import {
  edvEndpointForWrite,
  edvEndpointsForFetch,
  endpointsInFallbackOrder,
  guessEdvEnvironment,
} from './edv-endpoints';

const production = {
  id: 'production' as const,
  edvUrl: 'https://edv.truvera.io',
  authKey: 'prod',
};
const staging = {
  id: 'staging' as const,
  edvUrl: 'https://edv-staging.truvera.io',
  authKey: 'staging',
};
const both = [staging, production];
const SYNC_MARKER = 'SyncMarkerDocument';

describe('guessEdvEnvironment', () => {
  it('maps mainnet credential hosts to production', () => {
    expect(guessEdvEnvironment('https://creds.truvera.io/abc')).toBe(
      'production',
    );
    expect(guessEdvEnvironment('https://creds.dock.io/abc')).toBe('production');
    expect(guessEdvEnvironment('https://api.truvera.io/credentials/1')).toBe(
      'production',
    );
  });

  it('maps staging credential hosts to staging', () => {
    expect(guessEdvEnvironment('https://creds-staging.truvera.io/abc')).toBe(
      'staging',
    );
    expect(guessEdvEnvironment('https://creds-staging.dock.io/abc')).toBe(
      'staging',
    );
    expect(guessEdvEnvironment('https://api-staging.truvera.io/x')).toBe(
      'staging',
    );
  });

  it('does not guess testnet or unknown ids', () => {
    expect(
      guessEdvEnvironment('https://creds-testnet.truvera.io/abc'),
    ).toBeNull();
    expect(guessEdvEnvironment('https://api-testnet.truvera.io/x')).toBeNull();
    expect(guessEdvEnvironment('not-a-url')).toBeNull();
    expect(guessEdvEnvironment('did:key:z6Mk')).toBeNull();
    expect(guessEdvEnvironment(SYNC_MARKER)).toBeNull();
    expect(
      guessEdvEnvironment('https://CREDS-STAGING.truvera.io:443/abc?x=1'),
    ).toBe('staging');
    expect(guessEdvEnvironment('https://evilcreds.truvera.io/abc')).toBeNull();
    expect(guessEdvEnvironment(undefined)).toBeNull();
  });
});

describe('edvEndpointsForFetch', () => {
  it('tries the guessed endpoint first, then the other', () => {
    expect(
      edvEndpointsForFetch('https://creds-staging.truvera.io/abc', both).map(
        endpoint => endpoint.id,
      ),
    ).toEqual(['staging', 'production']);
    expect(
      edvEndpointsForFetch('https://creds.truvera.io/abc', both).map(
        endpoint => endpoint.id,
      ),
    ).toEqual(['production', 'staging']);
  });

  it('writes to the guessed endpoint', () => {
    expect(
      edvEndpointForWrite('https://creds-staging.truvera.io/abc', both)?.id,
    ).toBe('staging');
    expect(edvEndpointForWrite('did:key:z6Mk', both)?.id).toBe('production');
  });

  it('tries production then staging when the host does not name an EDV', () => {
    expect(
      edvEndpointsForFetch('https://creds-testnet.truvera.io/abc', both).map(
        endpoint => endpoint.id,
      ),
    ).toEqual(['production', 'staging']);
  });

  it('orders any other endpoint after production and staging', () => {
    const other = {
      id: 'other',
      edvUrl: 'https://edv-other.example',
      authKey: 'other',
    };
    expect(
      endpointsInFallbackOrder([other, staging, production]).map(
        endpoint => endpoint.id,
      ),
    ).toEqual(['production', 'staging', 'other']);
  });

  it('skips staging when the build does not include it', () => {
    expect(
      edvEndpointsForFetch('https://creds-testnet.truvera.io/abc', [
        production,
      ]).map(endpoint => endpoint.id),
    ).toEqual(['production']);
    expect(
      edvEndpointForWrite('https://creds-staging.truvera.io/abc', [production])
        ?.id,
    ).toBe('production');
  });
});
