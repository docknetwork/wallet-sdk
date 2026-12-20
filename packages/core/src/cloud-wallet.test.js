const EventEmitter = require('events');
const {
  generateCloudWalletMasterKey,
  recoverCloudWalletMasterKey,
  initializeCloudWallet,
  derivePasskeyVaultKeys,
  derivePasskeyEncryptionKey,
  initializePasskeyKeyMappingVault,
  enrollUserWithPasskey,
  authenticateWithPasskey,
  initializeCloudWalletWithPasskey,
  PASSKEY_KEY_MAPPING_TYPE,
} = require('./cloud-wallet');

const mockInitializeFromMasterKey = jest.fn().mockResolvedValue(undefined);
const mockInitializeFromMnemonic = jest.fn().mockResolvedValue(undefined);
const mockFind = jest.fn().mockResolvedValue({documents: []});
const mockDeriveBiometricKey = jest.fn().mockReturnValue(Buffer.alloc(32));
const mockDeriveKeys = jest.fn().mockResolvedValue({
  hmacKey: 'mock-hmac',
  agreementKey: 'mock-agreement',
  verificationKey: 'mock-verification',
});
const mockInitialize = jest.fn().mockResolvedValue(undefined);
const mockDeriveBiometricEncryptionKey = jest.fn().mockResolvedValue({
  key: Buffer.alloc(32),
  iv: Buffer.alloc(16),
});
const mockEncryptMasterKey = jest
  .fn()
  .mockResolvedValue(new Uint8Array([99, 99]));
const mockDecryptMasterKey = jest
  .fn()
  .mockResolvedValue(new Uint8Array([1, 2, 3]));
const mockGetController = jest.fn().mockResolvedValue('mock-controller');
const mockInsert = jest.fn().mockResolvedValue(undefined);
const mockUpdate = jest.fn().mockResolvedValue(undefined);
const mockDelete = jest.fn().mockResolvedValue(undefined);

jest.mock('@docknetwork/wallet-sdk-wasm/src/services/edv', () => ({
  edvService: {
    initializeFromMasterKey: (...args) => mockInitializeFromMasterKey(...args),
    initializeFromMnemonic: (...args) => mockInitializeFromMnemonic(...args),
    find: (...args) => mockFind(...args),
    deriveBiometricKey: (...args) => mockDeriveBiometricKey(...args),
    deriveKeys: (...args) => mockDeriveKeys(...args),
    initialize: (...args) => mockInitialize(...args),
    deriveBiometricEncryptionKey: (...args) =>
      mockDeriveBiometricEncryptionKey(...args),
    encryptMasterKey: (...args) => mockEncryptMasterKey(...args),
    decryptMasterKey: (...args) => mockDecryptMasterKey(...args),
    getController: (...args) => mockGetController(...args),
    insert: (...args) => mockInsert(...args),
    update: (...args) => mockUpdate(...args),
    delete: (...args) => mockDelete(...args),
  },
}));

const mockMnemonicGenerate = jest.fn();
const mockMnemonicToMiniSecret = jest.fn();

jest.mock('@docknetwork/wallet-sdk-wasm/src/services/util-crypto', () => ({
  utilCryptoService: {
    mnemonicGenerate: (...args) => mockMnemonicGenerate(...args),
    mnemonicToMiniSecret: (...args) => mockMnemonicToMiniSecret(...args),
  },
}));

function createMockDataStore() {
  return {
    events: new EventEmitter(),
    documents: {
      getDocumentById: jest.fn(),
      addDocument: jest.fn(),
      removeDocument: jest.fn(),
      updateDocument: jest.fn(),
      getAllDocuments: jest.fn().mockResolvedValue([]),
    },
  };
}

describe('cloud-wallet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('generateCloudWalletMasterKey', () => {
    it('should generate a mnemonic and master key', async () => {
      const mockMnemonic =
        'test mnemonic phrase with twelve words one two three four five six';
      const mockMasterKey = new Uint8Array([1, 2, 3, 4]);

      mockMnemonicGenerate.mockResolvedValue(mockMnemonic);
      mockMnemonicToMiniSecret.mockResolvedValue(mockMasterKey);

      const result = await generateCloudWalletMasterKey();

      expect(result.mnemonic).toBe(mockMnemonic);
      expect(result.masterKey).toBeInstanceOf(Uint8Array);
      expect(result.masterKey).toEqual(mockMasterKey);
    });

    it('should convert plain object to Uint8Array when JSON-RPC serialization occurs', async () => {
      const mockMnemonic = 'test mnemonic';
      const serializedKey = {0: 10, 1: 20, 2: 30};

      mockMnemonicGenerate.mockResolvedValue(mockMnemonic);
      mockMnemonicToMiniSecret.mockResolvedValue(serializedKey);

      const result = await generateCloudWalletMasterKey();

      expect(result.masterKey).toBeInstanceOf(Uint8Array);
      expect(result.masterKey).toEqual(new Uint8Array([10, 20, 30]));
    });
  });

  describe('recoverCloudWalletMasterKey', () => {
    it('should recover master key from mnemonic', async () => {
      const mockMasterKey = new Uint8Array([5, 6, 7, 8]);
      mockMnemonicToMiniSecret.mockResolvedValue(mockMasterKey);

      const result = await recoverCloudWalletMasterKey('test mnemonic');

      expect(result).toBeInstanceOf(Uint8Array);
      expect(result).toEqual(mockMasterKey);
      expect(mockMnemonicToMiniSecret).toHaveBeenCalledWith('test mnemonic');
    });

    it('should convert plain object to Uint8Array when JSON-RPC serialization occurs', async () => {
      const serializedKey = {0: 100, 1: 200};
      mockMnemonicToMiniSecret.mockResolvedValue(serializedKey);

      const result = await recoverCloudWalletMasterKey('test mnemonic');

      expect(result).toBeInstanceOf(Uint8Array);
      expect(result).toEqual(new Uint8Array([100, 200]));
    });
  });

  describe('initializeCloudWallet', () => {
    const edvUrl = 'https://edv.example.com';
    const authKey = 'test-auth-key';
    const stagingUrl = 'https://edv-staging.example.com';
    const bothEndpoints = [
      {id: 'production', edvUrl, authKey},
      {id: 'staging', edvUrl: stagingUrl, authKey: 'staging-key'},
    ];

    afterEach(() => {
      mockFind.mockReset().mockResolvedValue({documents: []});
      mockInitializeFromMnemonic.mockReset().mockResolvedValue(undefined);
      mockDelete.mockReset().mockResolvedValue(undefined);
    });

    it('should use masterKey when both masterKey and mnemonic are provided', async () => {
      const masterKey = new Uint8Array([1, 2, 3]);
      const dataStore = createMockDataStore();

      await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        masterKey,
        mnemonic: 'should be ignored',
      });

      expect(mockInitializeFromMasterKey).toHaveBeenCalledWith({
        masterKey,
        edvUrl,
        authKey,
      });
      expect(mockInitializeFromMnemonic).not.toHaveBeenCalled();
    });

    it('should use mnemonic when masterKey is not provided', async () => {
      const mnemonic = 'test mnemonic phrase';
      const dataStore = createMockDataStore();

      await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic,
      });

      expect(mockInitializeFromMnemonic).toHaveBeenCalledWith({
        mnemonic,
        edvUrl,
        authKey,
      });
      expect(mockInitializeFromMasterKey).not.toHaveBeenCalled();
    });

    it('should throw when neither masterKey nor mnemonic is provided', async () => {
      const dataStore = createMockDataStore();

      await expect(
        initializeCloudWallet({dataStore, edvUrl, authKey}),
      ).rejects.toThrow('Either masterKey or mnemonic is required');
    });

    it('pulls production then staging, and fetches a staging credential id from staging only', async () => {
      const dataStore = createMockDataStore();
      const credentialId = 'https://creds-staging.truvera.io/abc';
      mockFind.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl && params.equals) {
          return {documents: [{id: 'edv-doc', content: {id: credentialId}}]};
        }
        if (params.equals) {
          return {documents: []};
        }
        return {
          documents: [{content: {id: `from-${params.edvUrl}`}}],
        };
      });

      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      expect(
        mockInitializeFromMnemonic.mock.calls.map(call => call[0].edvUrl),
      ).toEqual([stagingUrl, edvUrl]);

      dataStore.documents.getDocumentById.mockResolvedValue(null);
      const pulled = await cloudWallet.pullDocuments();
      expect(pulled.documents.map(doc => doc.content.id)).toEqual([
        `from-${edvUrl}`,
        `from-${stagingUrl}`,
      ]);

      const found = await cloudWallet.findDocumentByContentId(credentialId);
      expect(found.content.id).toBe(credentialId);
      expect(mockFind).toHaveBeenCalledWith({
        edvUrl: stagingUrl,
        equals: {'content.id': credentialId},
      });
      expect(mockFind).not.toHaveBeenCalledWith({
        edvUrl,
        equals: {'content.id': credentialId},
      });
    });

    it('finds a staging credential id that was stored in production', async () => {
      const dataStore = createMockDataStore();
      const credentialId = 'https://creds-staging.truvera.io/legacy';
      mockFind.mockImplementation(async params => {
        if (params.edvUrl === edvUrl && params.equals) {
          return {documents: [{id: 'edv-doc', content: {id: credentialId}}]};
        }
        return {documents: []};
      });

      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      const found = await cloudWallet.findDocumentByContentId(credentialId);
      expect(found.content.id).toBe(credentialId);
      expect(mockFind.mock.calls.map(call => call[0].edvUrl)).toEqual([
        stagingUrl,
        edvUrl,
      ]);
    });

    it('skips a staging EDV that fails to initialize', async () => {
      const dataStore = createMockDataStore();
      mockInitializeFromMnemonic.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl) {
          throw new Error('staging down');
        }
      });
      mockFind.mockResolvedValue({documents: []});

      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      await cloudWallet.pullDocuments();
      expect(mockFind).toHaveBeenCalledTimes(1);
      expect(mockFind).toHaveBeenCalledWith({edvUrl});
    });

    it('deletes a document from every EDV that holds a copy', async () => {
      const dataStore = createMockDataStore();
      const credentialId = 'https://creds-staging.truvera.io/both';
      mockFind.mockImplementation(async params => ({
        documents: params.equals
          ? [{id: `doc-in-${params.edvUrl}`, content: {id: credentialId}}]
          : [],
      }));

      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      dataStore.events.emit('DocumentDeleted', credentialId);
      await new Promise(resolve => setTimeout(resolve, 0));
      await cloudWallet.waitForEdvIdle();

      expect(mockDelete.mock.calls.map(call => call[0].edvUrl)).toEqual([
        stagingUrl,
        edvUrl,
      ]);
    });

    it('still deletes the production copy when staging is unreachable', async () => {
      const dataStore = createMockDataStore();
      const credentialId = 'https://creds-staging.truvera.io/outage';
      mockFind.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl) {
          throw new Error('staging down');
        }
        return {
          documents: params.equals
            ? [{id: 'prod-doc', content: {id: credentialId}}]
            : [],
        };
      });

      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      dataStore.events.emit('DocumentDeleted', credentialId);
      await new Promise(resolve => setTimeout(resolve, 0));
      await cloudWallet.waitForEdvIdle();

      expect(mockDelete).toHaveBeenCalledTimes(1);
      expect(mockDelete.mock.calls[0][0].edvUrl).toBe(edvUrl);
    });

    it('falls back to production on lookup when staging is unreachable', async () => {
      const credentialId = 'https://creds-staging.truvera.io/outage';
      mockFind.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl) {
          throw new Error('staging down');
        }
        return {documents: [{id: 'prod-doc', content: {id: credentialId}}]};
      });

      const cloudWallet = await initializeCloudWallet({
        dataStore: createMockDataStore(),
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      const found = await cloudWallet.findDocumentByContentId(credentialId);
      expect(found.id).toBe('prod-doc');
    });

    it('reports a lookup error rather than not found when the write EDV could not be checked', async () => {
      mockFind.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl) {
          throw new Error('staging down');
        }
        return {documents: []};
      });

      const cloudWallet = await initializeCloudWallet({
        dataStore: createMockDataStore(),
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      await expect(
        cloudWallet.findDocumentByContentId(
          'https://creds-staging.truvera.io/missing',
        ),
      ).rejects.toThrow('staging down');
      await expect(
        cloudWallet.findDocumentByContentId('SyncMarkerDocument'),
      ).rejects.toThrow('staging down');
    });

    it('keeps the staging copy of a staging credential when both EDVs have it', async () => {
      const dataStore = createMockDataStore();
      dataStore.documents.getDocumentById.mockResolvedValue(null);
      const credentialId = 'https://creds-staging.truvera.io/dup';
      mockFind.mockImplementation(async params => ({
        documents: [
          {
            id: `doc-in-${params.edvUrl}`,
            content: {id: credentialId, from: params.edvUrl},
          },
        ],
      }));

      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      const pulled = await cloudWallet.pullDocuments();
      expect(pulled.documents).toHaveLength(1);
      expect(pulled.documents[0].content.from).toBe(stagingUrl);
      expect(dataStore.documents.addDocument).toHaveBeenCalledWith(
        {id: credentialId, from: stagingUrl},
        {stopPropagation: true},
      );
    });

    it('fails when the production EDV fails to initialize', async () => {
      mockInitializeFromMnemonic.mockRejectedValueOnce(new Error('prod down'));

      await expect(
        initializeCloudWallet({
          dataStore: createMockDataStore(),
          edvUrl,
          authKey,
          mnemonic: 'test mnemonic phrase',
          endpoints: [{id: 'production', edvUrl, authKey}],
        }),
      ).rejects.toThrow('prod down');
    });

    it('throws when no EDV endpoint can be initialized', async () => {
      mockInitializeFromMnemonic.mockRejectedValue(new Error('down'));

      await expect(
        initializeCloudWallet({
          dataStore: createMockDataStore(),
          edvUrl,
          authKey,
          mnemonic: 'test mnemonic phrase',
          endpoints: [
            {id: 'staging', edvUrl: stagingUrl, authKey: 'staging-key'},
            {
              id: 'staging',
              edvUrl: 'https://edv-staging-2.example.com',
              authKey: 'staging-key-2',
            },
          ],
        }),
      ).rejects.toThrow('No EDV endpoint could be initialized');
    });

    it('inserts a new document into the EDV its id routes to', async () => {
      const dataStore = createMockDataStore();
      const credentialId = 'https://creds-staging.truvera.io/new';
      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      dataStore.events.emit('DocumentCreated', {
        id: credentialId,
        type: 'VC',
      });
      await new Promise(resolve => setTimeout(resolve, 0));
      await cloudWallet.waitForEdvIdle();

      expect(mockInsert).toHaveBeenCalledWith({
        edvUrl: stagingUrl,
        document: {content: {id: credentialId, type: 'VC'}},
      });
    });

    it('updates a document in the EDV that holds it', async () => {
      const credentialId = 'https://creds.truvera.io/edit';
      mockFind.mockImplementation(async params => {
        if (params.equals) {
          return {documents: [{id: 'edv-doc', content: {id: credentialId}}]};
        }
        return {documents: []};
      });
      const cloudWallet = await initializeCloudWallet({
        dataStore: createMockDataStore(),
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      await cloudWallet.updateDocumentByContentId({
        id: credentialId,
        name: 'edited',
      });

      expect(mockUpdate).toHaveBeenCalledWith({
        edvUrl,
        document: {
          id: 'edv-doc',
          content: {id: credentialId, name: 'edited'},
        },
      });
    });

    it('does not retarget a staging credential onto production when staging failed to initialize', async () => {
      const credentialId = 'https://creds-staging.truvera.io/both';
      mockInitializeFromMnemonic.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl) {
          throw new Error('staging down');
        }
      });
      mockFind.mockResolvedValue({
        documents: [{id: 'prod-doc', content: {id: credentialId}}],
      });
      const cloudWallet = await initializeCloudWallet({
        dataStore: createMockDataStore(),
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      await expect(
        cloudWallet.updateDocumentByContentId({
          id: credentialId,
          name: 'edited',
        }),
      ).rejects.toThrow(`EDV ${stagingUrl} is not initialized`);
      expect(mockUpdate).not.toHaveBeenCalled();

      const found = await cloudWallet.findDocumentByContentId(credentialId);
      expect(found.id).toBe('prod-doc');
    });

    it('does not import a fallback copy while the preferred EDV cannot be listed', async () => {
      const dataStore = createMockDataStore();
      const credentialId = 'https://creds-staging.truvera.io/dup';
      mockFind.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl) {
          throw new Error('staging down');
        }
        return {
          documents: [{content: {id: credentialId, from: 'production'}}],
        };
      });
      dataStore.documents.getDocumentById.mockResolvedValue(null);
      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      const pulled = await cloudWallet.pullDocuments();
      expect(pulled.documents).toEqual([]);
      expect(dataStore.documents.addDocument).not.toHaveBeenCalled();

      mockFind.mockImplementation(async params => ({
        documents: [
          {
            content: {
              id: credentialId,
              from: params.edvUrl === stagingUrl ? 'staging' : 'production',
            },
          },
        ],
      }));
      const recovered = await cloudWallet.pullDocuments();
      expect(recovered.documents.map(doc => doc.content.from)).toEqual([
        'staging',
      ]);
      expect(dataStore.documents.addDocument).toHaveBeenCalledWith(
        {id: credentialId, from: 'staging'},
        {stopPropagation: true},
      );
    });

    it('imports a production-only copy of a staging credential once staging is listed', async () => {
      const dataStore = createMockDataStore();
      const credentialId = 'https://creds-staging.truvera.io/prod-only';
      mockFind.mockImplementation(async params =>
        params.edvUrl === edvUrl
          ? {documents: [{content: {id: credentialId, from: 'production'}}]}
          : {documents: []},
      );
      dataStore.documents.getDocumentById.mockResolvedValue(null);
      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      const pulled = await cloudWallet.pullDocuments();
      expect(pulled.documents.map(doc => doc.content.from)).toEqual([
        'production',
      ]);
      expect(dataStore.documents.addDocument).toHaveBeenCalledWith(
        {id: credentialId, from: 'production'},
        {stopPropagation: true},
      );
    });

    it('reports a failed non-preferred lookup instead of absence', async () => {
      const credentialId = 'https://creds-testnet.truvera.io/abc';
      mockFind.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl) {
          throw new Error('staging down');
        }
        return {documents: []};
      });
      const cloudWallet = await initializeCloudWallet({
        dataStore: createMockDataStore(),
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      await expect(
        cloudWallet.findDocumentByContentId(credentialId),
      ).rejects.toThrow('staging down');
      await expect(
        cloudWallet.updateDocumentByContentId({
          id: credentialId,
          name: 'edited',
        }),
      ).rejects.toThrow('staging down');
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('does not update a fallback copy when the preferred EDV cannot be checked', async () => {
      const credentialId = 'https://creds-staging.truvera.io/outage';
      mockFind.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl) {
          throw new Error('staging down');
        }
        return {documents: [{id: 'prod-doc', content: {id: credentialId}}]};
      });
      const cloudWallet = await initializeCloudWallet({
        dataStore: createMockDataStore(),
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      await expect(
        cloudWallet.updateDocumentByContentId({
          id: credentialId,
          name: 'edited',
        }),
      ).rejects.toThrow('staging down');
      expect(mockUpdate).not.toHaveBeenCalled();

      const found = await cloudWallet.findDocumentByContentId(credentialId);
      expect(found.id).toBe('prod-doc');
    });

    it('updates the fallback copy after the preferred EDV confirms it is absent', async () => {
      const credentialId = 'https://creds-staging.truvera.io/legacy';
      mockFind.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl) {
          return {documents: []};
        }
        return {documents: [{id: 'prod-doc', content: {id: credentialId}}]};
      });
      const cloudWallet = await initializeCloudWallet({
        dataStore: createMockDataStore(),
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      await cloudWallet.updateDocumentByContentId({
        id: credentialId,
        name: 'edited',
      });

      expect(mockUpdate).toHaveBeenCalledWith({
        edvUrl,
        document: {
          id: 'prod-doc',
          content: {id: credentialId, name: 'edited'},
        },
      });
    });

    it('throws when the document to update is not in any EDV', async () => {
      mockFind.mockResolvedValue({documents: []});
      const cloudWallet = await initializeCloudWallet({
        dataStore: createMockDataStore(),
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      await expect(
        cloudWallet.updateDocumentByContentId({
          id: 'https://creds.truvera.io/missing',
        }),
      ).rejects.toThrow('Document not found in EDV');
    });

    it('keeps a surviving copy out of later pulls when one delete fails', async () => {
      const dataStore = createMockDataStore();
      const credentialId = 'https://creds-staging.truvera.io/partial';
      mockFind.mockImplementation(async params => ({
        documents: [
          {id: `doc-in-${params.edvUrl}`, content: {id: credentialId}},
        ],
      }));
      mockDelete.mockImplementation(async params => {
        if (params.edvUrl === stagingUrl) {
          throw new Error('staging delete failed');
        }
      });
      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      dataStore.events.emit('DocumentDeleted', credentialId);
      await new Promise(resolve => setTimeout(resolve, 0));
      await cloudWallet.waitForEdvIdle();

      expect(mockDelete.mock.calls.map(call => call[0].edvUrl)).toEqual([
        stagingUrl,
        edvUrl,
      ]);
      expect(dataStore.documents.addDocument).not.toHaveBeenCalled();

      dataStore.documents.getDocumentById.mockResolvedValue(null);
      const pulled = await cloudWallet.pullDocuments();
      expect(pulled.documents).toEqual([]);
      expect(dataStore.documents.addDocument).not.toHaveBeenCalled();
    });

    it('does nothing when the document is absent from every EDV', async () => {
      const dataStore = createMockDataStore();
      mockFind.mockResolvedValue({documents: []});
      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      dataStore.events.emit(
        'DocumentDeleted',
        'https://creds.truvera.io/missing',
      );
      await new Promise(resolve => setTimeout(resolve, 0));
      await cloudWallet.waitForEdvIdle();

      expect(mockDelete).not.toHaveBeenCalled();
    });

    it('skips pulled documents that have no content id', async () => {
      const dataStore = createMockDataStore();
      mockFind.mockResolvedValue({
        documents: [
          {content: {name: 'nameless'}},
          {content: {id: 'https://creds.truvera.io/kept'}},
        ],
      });
      dataStore.documents.getDocumentById.mockResolvedValue({id: 'already'});
      const cloudWallet = await initializeCloudWallet({
        dataStore,
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: [{id: 'production', edvUrl, authKey}],
      });

      const pulled = await cloudWallet.pullDocuments();

      expect(pulled.documents.map(doc => doc.content.id)).toEqual([
        'https://creds.truvera.io/kept',
      ]);
      expect(dataStore.documents.addDocument).not.toHaveBeenCalled();
    });

    it('throws when every EDV fails to pull', async () => {
      mockFind.mockRejectedValue(new Error('all down'));
      const cloudWallet = await initializeCloudWallet({
        dataStore: createMockDataStore(),
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      await expect(cloudWallet.pullDocuments()).rejects.toThrow('all down');
    });

    it('deletes every document from every initialized EDV', async () => {
      mockFind.mockImplementation(async params => ({
        documents: [{id: `doc-${params.edvUrl}`}],
      }));
      const cloudWallet = await initializeCloudWallet({
        dataStore: createMockDataStore(),
        edvUrl,
        authKey,
        mnemonic: 'test mnemonic phrase',
        endpoints: bothEndpoints,
      });

      await cloudWallet.clearEdvDocuments();

      expect(mockDelete.mock.calls.map(call => call[0])).toEqual([
        {edvUrl, document: {id: `doc-${edvUrl}`}},
        {edvUrl: stagingUrl, document: {id: `doc-${stagingUrl}`}},
      ]);
    });
  });

  describe('passkey functions', () => {
    const edvUrl = 'https://edv.example.com';
    const authKey = 'test-auth-key';
    const prfOutput = new Uint8Array(32).fill(42);
    const identifier = 'user@example.com';

    describe('derivePasskeyVaultKeys', () => {
      it('should derive vault keys from PRF output and identifier', async () => {
        const result = await derivePasskeyVaultKeys(prfOutput, identifier);

        expect(mockDeriveBiometricKey).toHaveBeenCalledWith(
          expect.any(Buffer),
          identifier,
        );
        expect(mockDeriveKeys).toHaveBeenCalled();
        expect(result).toEqual({
          hmacKey: 'mock-hmac',
          agreementKey: 'mock-agreement',
          verificationKey: 'mock-verification',
        });
      });

      it('should convert prfOutput to Buffer before calling deriveBiometricKey', async () => {
        await derivePasskeyVaultKeys(prfOutput, identifier);

        const bufferArg = mockDeriveBiometricKey.mock.calls[0][0];
        expect(Buffer.isBuffer(bufferArg)).toBe(true);
        expect(bufferArg).toEqual(Buffer.from(prfOutput));
      });
    });

    describe('derivePasskeyEncryptionKey', () => {
      it('should derive encryption key from PRF output and identifier', async () => {
        const result = await derivePasskeyEncryptionKey(prfOutput, identifier);

        expect(mockDeriveBiometricEncryptionKey).toHaveBeenCalledWith(
          expect.any(Buffer),
          identifier,
        );
        expect(result).toHaveProperty('key');
        expect(result).toHaveProperty('iv');
      });
    });

    describe('initializePasskeyKeyMappingVault', () => {
      it('should initialize the EDV with derived vault keys', async () => {
        await initializePasskeyKeyMappingVault(
          edvUrl,
          authKey,
          prfOutput,
          identifier,
        );

        expect(mockInitialize).toHaveBeenCalledWith({
          hmacKey: 'mock-hmac',
          agreementKey: 'mock-agreement',
          verificationKey: 'mock-verification',
          edvUrl,
          authKey,
        });
      });
    });

    describe('enrollUserWithPasskey', () => {
      beforeEach(() => {
        mockMnemonicGenerate.mockResolvedValue('mock mnemonic phrase');
        mockMnemonicToMiniSecret.mockResolvedValue(
          new Uint8Array([1, 2, 3, 4]),
        );
      });

      it('should generate a master key and store it encrypted in the vault', async () => {
        const result = await enrollUserWithPasskey(
          edvUrl,
          authKey,
          prfOutput,
          identifier,
        );

        expect(result.mnemonic).toBe('mock mnemonic phrase');
        expect(result.masterKey).toEqual(new Uint8Array([1, 2, 3, 4]));
      });

      it('should encrypt the master key before storing', async () => {
        await enrollUserWithPasskey(edvUrl, authKey, prfOutput, identifier);

        expect(mockEncryptMasterKey).toHaveBeenCalledWith(
          new Uint8Array([1, 2, 3, 4]),
          expect.any(Buffer),
          expect.any(Buffer),
        );
      });

      it('should insert document with PASSKEY_KEY_MAPPING_TYPE', async () => {
        await enrollUserWithPasskey(edvUrl, authKey, prfOutput, identifier);

        expect(mockInsert).toHaveBeenCalledWith({
          document: {
            content: {
              id: 'mock-controller#master-key',
              type: PASSKEY_KEY_MAPPING_TYPE,
              encryptedKey: expect.objectContaining({
                data: expect.any(Array),
                iv: expect.any(Array),
              }),
            },
          },
        });
      });
    });

    describe('authenticateWithPasskey', () => {
      it('should initialize vault and retrieve decrypted master key', async () => {
        mockFind.mockResolvedValueOnce({
          documents: [
            {
              content: {
                id: 'mock-controller#master-key',
                encryptedKey: {
                  data: [99, 99],
                  iv: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                },
              },
            },
          ],
        });

        const result = await authenticateWithPasskey(
          edvUrl,
          authKey,
          prfOutput,
          identifier,
        );

        expect(mockInitialize).toHaveBeenCalled();
        expect(mockDecryptMasterKey).toHaveBeenCalled();
        expect(result).toEqual(new Uint8Array([1, 2, 3]));
      });

      it('should throw when no key mapping document is found', async () => {
        mockFind.mockResolvedValueOnce({documents: []});

        await expect(
          authenticateWithPasskey(edvUrl, authKey, prfOutput, identifier),
        ).rejects.toThrow('Authentication failed: Invalid identifier');
      });
    });

    describe('initializeCloudWalletWithPasskey', () => {
      it('should authenticate and initialize cloud wallet', async () => {
        mockFind.mockResolvedValueOnce({
          documents: [
            {
              content: {
                id: 'mock-controller#master-key',
                encryptedKey: {
                  data: [99, 99],
                  iv: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                },
              },
            },
          ],
        });

        const dataStore = createMockDataStore();
        await initializeCloudWalletWithPasskey(
          edvUrl,
          authKey,
          prfOutput,
          identifier,
          dataStore,
        );

        expect(mockInitializeFromMasterKey).toHaveBeenCalledWith({
          masterKey: new Uint8Array([1, 2, 3]),
          edvUrl,
          authKey,
        });
      });
    });
  });
});
