import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/utils/citizenRegistration.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { optionalCpfToApi } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('empty CPF is omitted from registration payloads', () => {
  for (const cpf of ['', '   ']) {
    assert.equal(optionalCpfToApi(cpf), undefined);
    assert.equal(JSON.stringify({ cpf: optionalCpfToApi(cpf) }), '{}');
  }
});
test('filled CPF is normalized and validated', () => {
  assert.equal(optionalCpfToApi('123.456.789-01'), '12345678901');
  for (const cpf of ['123', '123456789012', 'abc', '...']) {
    assert.throws(() => optionalCpfToApi(cpf), /11 dígitos/);
  }
});
