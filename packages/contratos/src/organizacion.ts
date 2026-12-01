import { z } from 'zod';

/** Área o departamento de la organización (Configuración → Áreas). */
export interface AreaVista {
  id: string;
  codigo: string;
  nombre: string;
  colorHex: string;
  activo: boolean;
  /** Solicitudes que la usan (no se puede borrar, solo desactivar) */
  solicitudes?: number;
}

export const esquemaArea = z.object({
  nombre: z.string().trim().min(2, 'Mínimo 2 caracteres').max(120),
  codigo: z.string().trim().max(20).regex(/^[A-Z0-9_-]*$/i, 'Solo letras, números, guion y guion bajo').optional().or(z.literal('')),
  colorHex: z.string().regex(/^#[0-9a-f]{6}$/i, 'Color #RRGGBB').optional(),
  activo: z.boolean().default(true),
});
export type NuevaArea = z.input<typeof esquemaArea>;

/** Código por defecto a partir del nombre: "Imagenología" → "IMAGENOLOGIA". */
export function codigoDesdeNombre(nombre: string): string {
  return nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);
}

/** Elemento de un catálogo externo (intranet): servidores de conexión y empresas. */
export interface ItemCatalogo {
  id: string;
  nombre: string;
  /** Solo servidores de conexión: puerto y base de datos (nunca usuario ni clave) */
  puerto?: number | null;
  baseDatos?: string | null;
}

/** Servidor de conexión elegido al iniciar sesión (variable de sesión del navegador). */
export interface ServidorConexion {
  ip: string;
  nombre: string;
  puerto: number | null;
  baseDatos: string | null;
}

const CLAVES_ID = ['ip_conexion', 'ipconexion', 'ipservidor', 'ip', 'direccionip', 'id', 'codigo', 'cod', 'codigoempresa', 'idempresa', 'idservidor', 'codempresa', 'nit', 'value', 'clave', 'key'];
const CLAVES_NOMBRE = ['nombre', 'descripcion', 'name', 'nombreempresa', 'razonsocial', 'empresa', 'servidor', 'nombreservidor', 'text', 'label', 'host', 'alias'];

/**
 * Convierte la respuesta de la intranet en una lista {id, nombre}, sin conocer de antemano su forma:
 * acepta un arreglo, o un objeto con el arreglo en data/datos/result/resultado/items/lista/value;
 * elementos texto u objeto (reconoce id/codigo… y nombre/descripcion/razonSocial…, sin distinguir mayúsculas).
 */
export function normalizarCatalogo(respuesta: unknown): ItemCatalogo[] {
  let lista: unknown = respuesta;
  if (lista && typeof lista === 'object' && !Array.isArray(lista)) {
    const o = lista as Record<string, unknown>;
    const clave = Object.keys(o).find((k) => Array.isArray(o[k]) && ['$values', 'data', 'datos', 'result', 'resultado', 'items', 'lista', 'value', 'servidores', 'empresas'].includes(k.toLowerCase()))
      ?? Object.keys(o).find((k) => Array.isArray(o[k]));
    lista = clave ? o[clave] : [];
  }
  if (!Array.isArray(lista)) return [];
  const vistos = new Set<string>();
  const salida: ItemCatalogo[] = [];
  for (const e of lista) {
    let id = '';
    let nombre = '';
    if (typeof e === 'string' || typeof e === 'number') {
      id = String(e); nombre = String(e);
    } else if (e && typeof e === 'object') {
      // Las respuestas .NET con referencias traen "$id"/"$ref": no son datos
      const o = Object.fromEntries(Object.entries(e as Record<string, unknown>).filter(([k]) => !k.startsWith('$')));
      const mapa = new Map(Object.keys(o).map((k) => [k.toLowerCase(), o[k]]));
      const valor = (claves: string[]) => {
        for (const c of claves) { const v = mapa.get(c); if (v !== undefined && v !== null && String(v).trim()) return String(v).trim(); }
        return '';
      };
      nombre = valor(CLAVES_NOMBRE);
      id = valor(CLAVES_ID);
      // Sin claves conocidas: primer texto como nombre y primer valor como id
      const valores = Object.values(o).filter((v) => typeof v === 'string' || typeof v === 'number').map((v) => String(v).trim()).filter(Boolean);
      if (!nombre) nombre = valores.find((v) => Number.isNaN(Number(v))) ?? valores[0] ?? '';
      if (!id) id = valores[0] ?? nombre;
    }
    if (!id || !nombre || vistos.has(id)) continue;
    vistos.add(id);
    const item: ItemCatalogo = { id: id.slice(0, 60), nombre: nombre.slice(0, 200) };
    if (e && typeof e === 'object') {
      const mapa = new Map(Object.keys(e).map((k) => [k.toLowerCase(), (e as Record<string, unknown>)[k]]));
      const puerto = ['puerto', 'portconexion', 'port'].map((k) => Number(mapa.get(k))).find((n) => Number.isInteger(n) && n > 0);
      const bd = ['basedatos', 'bdconexion', 'bd', 'database'].map((k) => mapa.get(k)).find((v) => typeof v === 'string' && v.trim());
      if (puerto) item.puerto = puerto;
      if (bd) item.baseDatos = String(bd).trim().slice(0, 120);
    }
    salida.push(item);
  }
  return salida;
}

/** Configuración pública de la integración con la intranet (GET /api/catalogos/configuracion). */
export interface ConfigIntranet {
  /** false (INTRANET_OBLIGATORIA=false en el .env): se entra y se crean solicitudes sin servidor ni empresa */
  obligatoria: boolean;
}
