import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/utils/citizenRegistration.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { cpfToApi } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('exige CPF no cadastro', () => {
  for (const cpf of ['', '   ']) {
    assert.throws(() => cpfToApi(cpf), /Informe seu CPF/);
  }
});

test('normaliza CPF com máscara e valida os dígitos verificadores', () => {
  assert.equal(cpfToApi(' 529.982.247-25 '), '52998224725');
  assert.equal(cpfToApi('01234567890'), '01234567890');
  for (const cpf of ['123', '123456789012', 'abc', '...', '52998224725x', '11111111111', '52998224726']) {
    assert.throws(() => cpfToApi(cpf), /CPF válido/);
  }
});
