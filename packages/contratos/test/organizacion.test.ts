import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codigoDesdeNombre, esquemaArea } from '../src/organizacion';

test('código de área desde el nombre', () => {
  assert.equal(codigoDesdeNombre('Imagenología'), 'IMAGENOLOGIA');
  assert.equal(codigoDesdeNombre('Talento humano'), 'TALENTO_HUMANO');
});

test('esquema de área: nombre obligatorio y código válido', () => {
  assert.equal(esquemaArea.safeParse({ nombre: 'Facturación' }).success, true);
  assert.equal(esquemaArea.safeParse({ nombre: 'F' }).success, false);
  assert.equal(esquemaArea.safeParse({ nombre: 'Facturación', codigo: 'FAC TURA' }).success, false);
});
