import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function loadModule(path, dependencies, FormDataClass = FormData) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', 'FormData', outputText)(module, module.exports, (id) => {
    if (!(id in dependencies)) throw new Error(`Unexpected dependency: ${id}`);
    return dependencies[id];
  }, FormDataClass);
  return module.exports;
}

function setupQueue() {
  const files = new Map();
  const uri = (parts) => parts.map((part) => typeof part === 'string' ? part : part.uri).join('/');
  class Directory {
    constructor(...parts) { this.uri = uri(parts); }
    get exists() { return true; }
    create() {}
    delete() { for (const key of files.keys()) if (key.startsWith(`${this.uri}/`)) files.delete(key); }
  }
  class File {
    constructor(...parts) { this.uri = uri(parts); }
    get exists() { return files.has(this.uri); }
    create() { files.set(this.uri, ''); }
    write(value) { files.set(this.uri, value); }
    async text() { return files.get(this.uri); }
    delete() { files.delete(this.uri); }
    async copy(destination) { files.set(destination.uri, files.get(this.uri)); }
    async move(destination) { await this.copy(destination); this.delete(); }
  }
  const storage = loadModule('src/offline/pendingServiceRequestStorage.ts', {
    'expo-file-system': { Directory, File, Paths: { document: 'document' } },
  });
  return { storage, files };
}

const payload = {
  categoryId: 'OTHER',
  description: 'Farmácia municipal sem dipirona disponível.', latitude: -10, longitude: -48,
  street: 'Rua A', district: 'Centro', city: 'Cidade', state: 'TO', images: [],
};

test('registra offline sem fotos e sincroniza quando houver conexão', async () => {
  const { storage } = setupQueue();
  const pending = await storage.savePendingServiceRequest('citizen', payload);
  assert.deepEqual(pending.payload.images, []);
  assert.equal((await storage.getPendingServiceRequests('citizen')).length, 1);
  assert.deepEqual(await storage.getPendingServiceRequests('another-citizen'), []);
  const sent = [];
  const sync = loadModule('src/offline/pendingServiceRequestSync.ts', {
    '@/src/lib/api': { isApiRequestError: () => false },
    '@/src/offline/pendingServiceRequestStorage': storage,
    '@/src/services/serviceRequestService': { serviceRequestService: { create: async (data) => sent.push(data) } },
  });
  const result = await sync.syncPendingServiceRequests('citizen');
  assert.equal(result.sent, 1);
  assert.equal(result.failed, 0);
  assert.deepEqual(sent[0].images, []);
  assert.equal(sent[0].clientRequestId, pending.localId);
  assert.deepEqual(await storage.getPendingServiceRequests('citizen'), []);
});

test('fila offline preserva fotos opcionais e o limite máximo de cinco', async () => {
  const { storage, files } = setupQueue();
  files.set('camera/photo.jpg', 'image-data');
  const images = [{ uri: 'camera/photo.jpg', name: 'photo.jpg', type: 'image/jpeg' }];
  const pending = await storage.savePendingServiceRequest('citizen', { ...payload, images });
  assert.equal(pending.payload.images.length, 1);
  assert.equal(files.get(pending.payload.images[0].uri), 'image-data');
  await assert.rejects(storage.savePendingServiceRequest('citizen', { ...payload, images: Array(6).fill(images[0]) }), /no máximo 5 fotos/);
  assert.equal((await storage.getPendingServiceRequests('citizen')).length, 1);
});

test('envio online aceita zero fotos e continua anexando fotos quando fornecidas', async () => {
  const submissions = [];
  class NativeFormData {
    entries = [];
    append(key, value) { this.entries.push([key, value]); }
  }
  const { serviceRequestService } = loadModule('src/services/serviceRequestService.ts', {
    '@/src/lib/api': { api: { post: async (_url, body) => { submissions.push(body.entries); return { data: { id: 'request' } }; } } },
    '@/src/offline/requestFormCacheStorage': { saveCachedServiceCategories: async () => {} },
  }, NativeFormData);
  await serviceRequestService.create(payload);
  assert.equal(submissions[0].filter(([key]) => key === 'images').length, 0);
  assert.equal(submissions[0].find(([key]) => key === 'description')[1], payload.description);
  await serviceRequestService.create({ ...payload, images: [{ uri: 'camera/photo.jpg' }] });
  assert.equal(submissions[1].filter(([key]) => key === 'images').length, 1);
  const before = submissions.length;
  await assert.rejects(serviceRequestService.create({ ...payload, categoryId: undefined }), /Selecione uma categoria/);
  assert.equal(submissions.length, before);
});

test('DEF05: não grava na fila offline sem uma categoria escolhida', async () => {
  const { storage } = setupQueue();
  await assert.rejects(storage.savePendingServiceRequest('citizen', { ...payload, categoryId: undefined }), /Selecione uma categoria/);
  assert.deepEqual(await storage.getPendingServiceRequests('citizen'), []);
});

test('reconexão envia sem botão mesmo quando o pedido é salvo depois do evento e a primeira tentativa falha', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const { storage } = setupQueue();
  const sent = [];
  const invalidated = [];
  const sync = loadModule('src/offline/pendingServiceRequestSync.ts', {
    '@/src/lib/api': { isApiRequestError: (error) => error.name === 'ApiRequestError' },
    '@/src/offline/pendingServiceRequestStorage': storage,
    '@/src/services/serviceRequestService': { serviceRequestService: { create: async (data) => {
      sent.push(data.clientRequestId);
      if (sent.length === 1) {
        throw Object.assign(new Error('Sem conexão'), { name: 'ApiRequestError' });
      }
    } } },
  });

  let networkChanged;
  let cleanup;
  const auth = { user: { id: 'citizen' }, status: 'authenticated' };
  const { usePendingServiceRequestSync } = loadModule('hooks/usePendingServiceRequestSync.ts', {
    '@react-native-community/netinfo': { addEventListener: (listener) => {
      networkChanged = listener;
      return () => {};
    } },
    react: { useEffect: (effect) => { cleanup = effect(); } },
    'react-native': {
      AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
      Platform: { OS: 'android' },
    },
    '@/src/lib/queryClient': { queryClient: { invalidateQueries: async ({ queryKey }) => invalidated.push(queryKey) } },
    '@/src/offline/pendingServiceRequestStorage': storage,
    '@/src/offline/pendingServiceRequestSync': sync,
    '@/src/store/authStore': { useAuthStore: Object.assign((select) => select(auth), { getState: () => auth }) },
  });
  usePendingServiceRequestSync();
  t.after(cleanup);

  networkChanged({ isConnected: false, isInternetReachable: false });
  assert.deepEqual(sent, []);
  networkChanged({ isConnected: true, isInternetReachable: true });
  await settle();

  const pending = await storage.savePendingServiceRequest('citizen', payload);
  await settle();
  assert.deepEqual(sent, [pending.localId]);
  assert.equal((await storage.getPendingServiceRequests('citizen'))[0].status, 'PENDING');

  t.mock.timers.tick(5_000);
  await settle();
  assert.deepEqual(sent, [pending.localId, pending.localId]);
  assert.deepEqual(await storage.getPendingServiceRequests('citizen'), []);
  assert.ok(invalidated.some(([key]) => key === 'service-requests'));
});

test('prefeitura indisponível preserva o pedido, não repete automaticamente e não trava o próximo', async () => {
  const { storage } = setupQueue();
  const rejected = await storage.savePendingServiceRequest('citizen', payload);
  const valid = await storage.savePendingServiceRequest('citizen', { ...payload, city: 'Outra cidade' });
  const attempts = [];
  const message = 'Esta cidade ainda não possui uma prefeitura ativa com gestor cadastrado no Urbanize';
  const sync = loadModule('src/offline/pendingServiceRequestSync.ts', {
    '@/src/lib/api': { isApiRequestError: (error) => error.status === 400 },
    '@/src/offline/pendingServiceRequestStorage': storage,
    '@/src/services/serviceRequestService': { serviceRequestService: { create: async (data) => {
      attempts.push(data.clientRequestId);
      if (data.clientRequestId === rejected.localId) {
        throw Object.assign(new Error(message), { status: 400 });
      }
    } } },
  });

  const result = await sync.syncPendingServiceRequests('citizen');
  assert.equal(result.sent, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.shouldRetry, false);
  const [remaining] = await storage.getPendingServiceRequests('citizen');
  assert.equal(remaining.status, 'FAILED');
  assert.equal(remaining.lastError, message);
  await sync.syncPendingServiceRequests('citizen');
  assert.deepEqual(attempts.sort(), [rejected.localId, valid.localId].sort());
});
