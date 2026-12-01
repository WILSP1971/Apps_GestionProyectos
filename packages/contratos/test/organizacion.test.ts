import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codigoDesdeNombre, normalizarCatalogo } from '../src/organizacion';

test('catálogo: arreglo de objetos con claves en distintas mayúsculas', () => {
  assert.deepEqual(normalizarCatalogo([{ IdEmpresa: 1, RazonSocial: 'Clínica Campbell' }, { idEmpresa: 2, razonSocial: 'Esculapio' }]),
    [{ id: '1', nombre: 'Clínica Campbell' }, { id: '2', nombre: 'Esculapio' }]);
});

test('catálogo: envuelto en data / textos sueltos / duplicados', () => {
  assert.deepEqual(normalizarCatalogo({ success: true, data: [{ codigo: 'SRV1', descripcion: 'Producción' }] }), [{ id: 'SRV1', nombre: 'Producción' }]);
  assert.deepEqual(normalizarCatalogo(['SRV-A', 'SRV-B', 'SRV-A']), [{ id: 'SRV-A', nombre: 'SRV-A' }, { id: 'SRV-B', nombre: 'SRV-B' }]);
  assert.deepEqual(normalizarCatalogo({ Servidores: [{ Servidor: '10.0.0.5', Alias: 'Principal' }] }), [{ id: '10.0.0.5', nombre: '10.0.0.5' }]);
});

test('catálogo: claves desconocidas usan los primeros valores', () => {
  assert.deepEqual(normalizarCatalogo([{ x: 7, y: 'Sede Norte' }]), [{ id: '7', nombre: 'Sede Norte' }]);
  assert.deepEqual(normalizarCatalogo(null), []);
});

test('código de área desde el nombre', () => {
  assert.equal(codigoDesdeNombre('Imagenología'), 'IMAGENOLOGIA');
  assert.equal(codigoDesdeNombre('Talento humano'), 'TALENTO_HUMANO');
});

test('catálogo: formato .NET con $id/$values e IP de conexión', () => {
  assert.deepEqual(normalizarCatalogo({ $id: '1', $values: [{ $id: '2', Ip_Conexion: '192.168.2.235', NombreServidor: 'Principal' }] }),
    [{ id: '192.168.2.235', nombre: 'Principal' }]);
});

test('catálogo: servidores de la intranet (sin exponer usuario ni clave)', () => {
  const r = normalizarCatalogo([
    { $id: '1', Ip_Conexion: '192.168.16.251', Descripcion: 'Bahia', Puerto: 3306, BaseDatos: 'bd', Usuario: 'x', Clave: 'y' },
    { $id: '2', Ip_Conexion: '192.168.9.252', Descripcion: 'Baru', Puerto: 3306, BaseDatos: 'bd', Usuario: 'x', Clave: 'y' },
  ]);
  assert.deepEqual(r, [{ id: '192.168.16.251', nombre: 'Bahia', puerto: 3306, baseDatos: 'bd' }, { id: '192.168.9.252', nombre: 'Baru', puerto: 3306, baseDatos: 'bd' }]);
  assert.ok(!JSON.stringify(r).includes('Clave'));
});
