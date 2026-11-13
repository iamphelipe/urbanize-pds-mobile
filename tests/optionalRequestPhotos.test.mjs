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
