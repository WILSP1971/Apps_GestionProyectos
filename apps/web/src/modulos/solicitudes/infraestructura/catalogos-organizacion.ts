import { codigoDesdeNombre, type AreaVista, type ItemCatalogo, type NuevaArea, type ServidorConexion } from '@sierraflow/contratos';
import { apiFetch } from '@/lib/api';
import { dbLocal } from '@/lib/offline/db';
import { nuevoId } from '@/lib/utils';

/** Áreas de prueba del modo demo (las mismas que siembra la migración 021). */
const AREAS_DEMO: AreaVista[] = ['Admisiones', 'Calidad', 'Financiera', 'Contabilidad', 'Urgencias', 'Imagenología', 'Facturación',
  'Radicación', 'Auditoría', 'Laboratorio'].map((nombre, i) => ({
  id: `area-${i + 1}`, codigo: codigoDesdeNombre(nombre), nombre, colorHex: '#14B8A6', activo: true, solicitudes: 0,
}));
const EMPRESAS_DEMO: ItemCatalogo[] = [{ id: '1', nombre: 'Empresa de prueba 1' }, { id: '2', nombre: 'Empresa de prueba 2' }];

/**
 * Servidor de conexión elegido al iniciar sesión (variable de sesión: IpConexion, PortConexion, BdConexion).
 * Se guarda en el navegador y se borra al cerrar sesión; sin él no se entra a la aplicación.
 */
export const CLAVE_SERVIDOR = 'sierraflow.servidor';
export const EVENTO_SERVIDOR = 'sierraflow:servidor';
export function servidorElegido(): ServidorConexion | null {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE_SERVIDOR) ?? 'null') as Partial<ServidorConexion> | null;
    return s?.ip ? { ip: s.ip, nombre: s.nombre ?? s.ip, puerto: s.puerto ?? null, baseDatos: s.baseDatos ?? null } : null;
  } catch { return null; }
}
export function guardarServidor(item: ItemCatalogo | null) {
  try {
    const s: ServidorConexion | null = item ? { ip: item.id, nombre: item.nombre, puerto: item.puerto ?? null, baseDatos: item.baseDatos ?? null } : null;
    if (s) localStorage.setItem(CLAVE_SERVIDOR, JSON.stringify(s)); else localStorage.removeItem(CLAVE_SERVIDOR);
    document.cookie = `sf_servidor=${s ? encodeURIComponent(s.ip) : ''}; path=/; max-age=${s ? 60 * 60 * 24 * 30 : 0}; samesite=lax`;
    window.dispatchEvent(new Event(EVENTO_SERVIDOR));
  } catch { /* sin almacenamiento */ }
}

/** Con conexión pide al servidor y guarda copia; sin conexión (o si falla) usa la última copia guardada. */
async function conCopia<T>(clave: string, pedir: () => Promise<T>, vacio: T): Promise<{ datos: T; error?: string }> {
  const guardada = (await dbLocal.meta.get(clave))?.valor as T | undefined;
  if (!navigator.onLine) return { datos: guardada ?? vacio };
  try {
    const datos = await pedir();
    await dbLocal.meta.put({ clave, valor: datos });
    return { datos };
  } catch (e) {
    return { datos: guardada ?? vacio, error: (e as Error).message };
  }
}

export async function obtenerAreas(modoDemo: boolean): Promise<AreaVista[]> {
  if (modoDemo) return ((await dbLocal.meta.get('demo:areas'))?.valor as AreaVista[] | undefined ?? AREAS_DEMO).filter((a) => a.activo);
  return (await conCopia('cat:areas', () => apiFetch<AreaVista[]>('/catalogos/areas'), [] as AreaVista[])).datos;
}

/** Empresas de la intranet para el servidor elegido al iniciar sesión. */
export async function obtenerEmpresas(modoDemo: boolean): Promise<{ datos: ItemCatalogo[]; error?: string }> {
  if (modoDemo) return { datos: EMPRESAS_DEMO };
  const s = servidorElegido();
  if (!s) return { datos: [], error: 'No hay servidor de conexión' };
  const q = new URLSearchParams({ ip: s.ip, ...(s.puerto ? { puerto: String(s.puerto) } : {}), ...(s.baseDatos ? { bd: s.baseDatos } : {}) });
  return conCopia(`cat:empresas:${s.ip}:${s.baseDatos ?? ''}`, () => apiFetch<ItemCatalogo[]>(`/catalogos/empresas?${q}`), [] as ItemCatalogo[]);
}

/** Configuración → Áreas (ADMIN). */
export interface FuenteAreas {
  listar(): Promise<AreaVista[]>;
  guardar(id: string | null, datos: NuevaArea): Promise<AreaVista>;
}

export const areasApi: FuenteAreas = {
  listar: () => apiFetch('/admin/areas'),
  guardar: (id, datos) => apiFetch(id ? `/admin/areas/${id}` : '/admin/areas', { method: id ? 'PATCH' : 'POST', body: datos }),
};

export const areasDemo: FuenteAreas = {
  listar: async () => ((await dbLocal.meta.get('demo:areas'))?.valor as AreaVista[] | undefined) ?? AREAS_DEMO,
  async guardar(id, d) {
    const lista = await areasDemo.listar();
    if (lista.some((a) => a.id !== id && a.nombre.trim().toLowerCase() === d.nombre.trim().toLowerCase())) {
      throw new Error(`Ya existe un área llamada "${d.nombre.trim()}"`);
    }
    const previa = lista.find((a) => a.id === id);
    const area: AreaVista = {
      id: id ?? nuevoId(), nombre: d.nombre.trim(), codigo: (d.codigo || previa?.codigo || codigoDesdeNombre(d.nombre)).toUpperCase(),
      colorHex: d.colorHex ?? previa?.colorHex ?? '#14B8A6', activo: d.activo ?? true, solicitudes: previa?.solicitudes ?? 0,
    };
    await dbLocal.meta.put({ clave: 'demo:areas', valor: id ? lista.map((a) => (a.id === id ? area : a)) : [...lista, area] });
    return area;
  },
};
