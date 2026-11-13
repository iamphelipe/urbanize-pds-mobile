import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../app/(citizen)/new-request.tsx', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
});

function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== 'object') return [];
  return [value, ...nodes(value.props?.children)];
}
function text(value) {
  if (Array.isArray(value)) return value.map(text).join('');
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return text(value?.props?.children ?? '');
}
const asset = index => ({ uri: `file:///photo-${index}.jpg`, fileName: `photo-${index}.jpg`, mimeType: 'image/jpeg' });

function setup({ online = true, library = async () => ({ canceled: false, assets: [asset(1)] }), cameraGranted = true } = {}) {
  const states = [], refs = [], sent = [], queued = [], galleryCalls = [], cameraCalls = [];
  let stateIndex = 0, refIndex = 0, cameraPermissions = 0, root;
  const store = { user: { id: 'citizen' }, status: 'authenticated' };
  const useAuthStore = Object.assign(selector => selector(store), { getState: () => store });
  const dependencies = {
    react: {
      useState(initial) {
        const i = stateIndex++;
        if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial;
        return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }];
      },
      useRef(initial) { const i = refIndex++; return refs[i] ??= { current: initial }; },
      useEffect() {}, useMemo: callback => callback(), useCallback: callback => callback,
    },
    'react-native': { Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: value => value } },
    'expo-image': { Image: 'Image' },
    '@expo/vector-icons': { MaterialIcons: 'MaterialIcons' },
    'expo-location': {},
    'expo-image-picker': {
      MediaTypeOptions: { Images: 'images' },
      requestCameraPermissionsAsync: async () => { cameraPermissions++; return { granted: cameraGranted }; },
      launchCameraAsync: async options => { cameraCalls.push(options); return { canceled: false, assets: [asset(0)] }; },
      launchImageLibraryAsync: async options => { galleryCalls.push(options); return library(options); },
    },
    'expo-router': { router: { push() {}, replace() {} }, useLocalSearchParams: () => ({ latitude: '-16', longitude: '-49', street: 'Rua 38', district: 'Marista', city: 'Goiânia', state: 'GO' }) },
    '@tanstack/react-query': {
      useQueryClient: () => ({ invalidateQueries: async () => {} }),
      useMutation: () => ({ isPending: false, mutate: payload => sent.push(payload) }),
      useQuery: ({ queryKey }) => ({
        isPending: false, isError: false, isLoading: false,
        data: queryKey[0] === 'municipality-region-availability'
          ? { available: true, municipality: { id: 'municipality', name: 'Goiânia', state: 'GO' }, matchedRegion: null }
          : { municipality: { id: 'municipality', name: 'Goiânia', state: 'GO' }, categories: [
              { id: 'category', name: 'Roçagem', department: { id: 'department', name: 'Obras' }, routesAutomatically: true },
              { id: null, name: 'Outros', department: null, routesAutomatically: false },
            ] },
      }),
    },
    '@/src/store/authStore': { useAuthStore },
    '@/hooks/useOnlineStatus': { useOnlineStatus: () => online },
    '@/src/theme/theme': { colors: {}, radii: {}, spacing: {} },
    '@/src/components/Button': { Button: 'Button' },
    '@/src/components/Input': { Input: 'Input' },
    '@/src/components/Screen': { Screen: 'Screen' },
    '@/src/components/PlatformDisclosure': { PlatformDisclosure: 'PlatformDisclosure' },
    '@/src/offline/requestFormCacheStorage': {},
    '@/src/offline/pendingServiceRequestStorage': { savePendingServiceRequest: async (_user, payload) => { queued.push(payload); } },
    '@/src/services/citizenAddressService': {},
    '@/src/services/municipalityRegionService': {},
    '@/src/services/serviceRequestService': { serviceRequestService: {} },
  };
  const testModule = { exports: {} };
  new Function('module', 'exports', 'require', outputText)(testModule, testModule.exports, id => {
    if (id === 'react/jsx-runtime') return require(id);
    assert.ok(Object.hasOwn(dependencies, id), `Dependência inesperada: ${id}`);
    return dependencies[id];
  });
  const render = () => { stateIndex = 0; refIndex = 0; root = testModule.exports.default(); return root; };
  const find = predicate => nodes(render()).find(predicate);
  const press = async label => {
    const button = find(node => node.type === 'Pressable' && text(node).startsWith(label));
    assert.ok(button, `Botão ausente: ${label}`);
    await button.props.onPress();
  };
  const submit = async () => {
    const button = nodes(render()).filter(node => node.type === 'Button').at(-1);
    await button.props.onPress();
  };
  find(node => node.type === 'Input' && node.props.label === 'Descrição').props.onChangeText('Entulho acumulado na rua');
  return { render, find, press, submit, sent, queued, galleryCalls, cameraCalls, cameraPermissions: () => cameraPermissions, images: () => nodes(render()).filter(node => node.type === 'Image') };
}

for (const online of [true, false]) {
  test(`DEF05: sem escolha não ${online ? 'envia online' : 'salva offline'} e não assume Outros`, async () => {
    const screen = setup({ online });
    await screen.submit();
    assert.equal(screen.sent.length, 0);
    assert.equal(screen.queued.length, 0);
    assert.match(text(screen.render()), /Selecione a área responsável e o tipo de serviço/);
    await screen.press('Não encontrei minha área');
    await screen.submit();
    assert.equal(screen.sent.length + screen.queued.length, 0, 'Escolher a área não seleciona Outros automaticamente');
    await screen.press('Outros');
    await screen.submit();
    const payloads = online ? screen.sent : screen.queued;
    assert.equal(payloads.length, 1);
    assert.equal(payloads[0].categoryId, 'OTHER');
    assert.deepEqual(payloads[0].images, []);
  });
}

test('DEF05: categoria cadastrada é explícita e muda ao trocar de área', async () => {
  const screen = setup();
  await screen.press('Obras');
  await screen.submit();
  assert.equal(screen.sent.length, 0);
  await screen.press('Roçagem');
  await screen.submit();
  assert.equal(screen.sent[0].categoryId, 'category');
  await screen.press('Não encontrei minha área');
  await screen.submit();
  assert.equal(screen.sent.length, 1);
});

test('DEF03: galeria seleciona várias fotos sem pedir permissão de câmera e preserva limite total', async () => {
  const screen = setup({ library: async () => ({ canceled: false, assets: [asset(1), asset(2), asset(3), asset(4), asset(5), asset(6)] }) });
  await screen.press('Câmera');
  await screen.press('Galeria');
  assert.equal(screen.cameraPermissions(), 1);
  assert.equal(screen.galleryCalls[0].selectionLimit, 4);
  assert.equal(screen.galleryCalls[0].allowsMultipleSelection, true);
  assert.deepEqual(screen.galleryCalls[0].mediaTypes, ['images']);
  assert.equal(screen.images().length, 5);
  assert.equal(screen.images()[0].props.source.uri, asset(0).uri);
  await screen.press('Galeria');
  assert.equal(screen.galleryCalls.length, 1);
});

test('DEF03: cancelar galeria preserva fotos; permissão da câmera negada não bloqueia galeria', async () => {
  const screen = setup({ cameraGranted: false });
  await screen.press('Câmera');
  assert.equal(screen.cameraCalls.length, 0);
  assert.match(text(screen.render()), /Permita o acesso à câmera/);
  await screen.press('Galeria');
  assert.equal(screen.images().length, 1);
  const canceled = setup({ library: async () => ({ canceled: true, assets: null }) });
  await canceled.press('Câmera');
  await canceled.press('Galeria');
  assert.equal(canceled.images().length, 1);
});

test('DEF03: falha da galeria mostra erro e permite tentar novamente', async () => {
  let attempts = 0;
  const screen = setup({ library: async () => { if (attempts++ === 0) throw new Error('Seletor indisponível'); return { canceled: false, assets: [asset(1)] }; } });
  await screen.press('Galeria');
  assert.match(text(screen.render()), /Não foi possível abrir a galeria/);
  await screen.press('Galeria');
  assert.equal(screen.images().length, 1);
});

test('DEF03: toques concorrentes abrem apenas um seletor e não duplicam fotos', async () => {
  let finish;
  const screen = setup({ library: () => new Promise(resolve => { finish = resolve; }) });
  const first = screen.press('Galeria');
  const second = screen.press('Galeria');
  assert.equal(screen.galleryCalls.length, 1);
  finish({ canceled: false, assets: [asset(1), asset(1)] });
  await Promise.all([first, second]);
  assert.equal(screen.images().length, 1);
});
