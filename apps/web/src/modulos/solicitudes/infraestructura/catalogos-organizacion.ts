import { codigoDesdeNombre, type AreaVista, type NuevaArea } from '@sierraflow/contratos';
import { apiFetch } from '@/lib/api';
import { dbLocal } from '@/lib/offline/db';
import { nuevoId } from '@/lib/utils';

/** Áreas de prueba del modo demo (las mismas que siembra la migración 021). */
const AREAS_DEMO: AreaVista[] = ['Admisiones', 'Calidad', 'Financiera', 'Contabilidad', 'Urgencias', 'Imagenología', 'Facturación',
  'Radicación', 'Auditoría', 'Laboratorio'].map((nombre, i) => ({
  id: `area-${i + 1}`, codigo: codigoDesdeNombre(nombre), nombre, colorHex: '#14B8A6', activo: true, solicitudes: 0,
}));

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
