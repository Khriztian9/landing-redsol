import test from 'node:test';
import assert from 'node:assert/strict';
import { detectarMatricula } from '../src/utils/matricula.js';

test('Pereira requiere el mismo número en cabecera y cupón', () => {
  const items = [
    { text: 'WEB-EEPVM05', x: .86, y: .01 },
    { text: '0012345', x: .85, y: .025 },
    { text: '99887766', x: .40, y: .30 },
  ];
  assert.equal(detectarMatricula(items), '');
  items.push({ text: '0012345', x: .13, y: .97 });
  assert.equal(detectarMatricula(items), '0012345');
  items.at(-1).text = '7654321';
  assert.equal(detectarMatricula(items), '');
});

test('Reconoce etiquetas explícitas y pide ayuda ante ambigüedad', () => {
  for (const text of ['Matrícula: 00123-4', 'MATRICULA Nro. 00123-4', 'MATRÍCULA #00123-4']) {
    assert.equal(detectarMatricula([{ text }]), '00123-4');
  }
  for (const text of ['', 'Factura 345 Medidor 123', 'Matrícula 123 Matrícula 456', 'Matrícula inmobiliaria 321']) {
    assert.equal(detectarMatricula([{ text }]), '');
  }
});
