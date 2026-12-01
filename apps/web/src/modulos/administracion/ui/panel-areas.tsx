'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, MapPin, Pencil, Plus, Search, WifiOff } from 'lucide-react';
import { codigoDesdeNombre, esquemaArea, type AreaVista } from '@sierraflow/contratos';
import { cn } from '@/lib/utils';
import { Boton, Tarjeta, Vacio } from '@/componentes/ui/primitivos';
import { useUsuario } from '@/componentes/layout/proveedores';
import { areasApi, areasDemo } from '@/modulos/solicitudes/infraestructura/catalogos-organizacion';

type Edicion = { id: string | null; nombre: string; codigo: string; colorHex: string; activo: boolean };
const COLORES = ['#14B8A6', '#0EA5E9', '#3B82F6', '#8B5CF6', '#EC4899', '#EF4444', '#F59E0B', '#EAB308', '#22C55E', '#84CC16'];

/**
 * Áreas o departamentos (ADMIN): el solicitante elige uno al crear la solicitud, y sirven para filtrar
 * bandejas y reportes. Un área con solicitudes no se borra: se desactiva para dejar de ofrecerla.
 */
export function PanelAreas() {
  const { modoDemo } = useUsuario();
  const fuente = modoDemo ? areasDemo : areasApi;
  const [areas, setAreas] = useState<AreaVista[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [editando, setEditando] = useState<Edicion | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    fuente.listar().then(setAreas).catch((e: Error) => setError(navigator.onLine ? e.message : 'sin-conexion'));
  }, [fuente]);

  const filtradas = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (areas ?? []).filter((a) => !t || `${a.nombre} ${a.codigo}`.toLowerCase().includes(t))
      .sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre, 'es'));
  }, [areas, q]);

  const guardar = async () => {
    if (!editando) return;
    const datos = esquemaArea.safeParse(editando);
    if (!datos.success) { toast.error(datos.error.issues[0]?.message ?? 'Revisa los datos'); return; }
    setGuardando(true);
    try {
      const area = await fuente.guardar(editando.id, datos.data);
      setAreas((l) => (editando.id ? (l ?? []).map((a) => (a.id === area.id ? area : a)) : [...(l ?? []), area]));
      toast.success(editando.id ? 'Área actualizada' : 'Área agregada');
      setEditando(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  if (error) return <Vacio icono={<WifiOff className="size-8" />} titulo={error === 'sin-conexion' ? 'Necesitas conexión' : 'No se pudo cargar'} texto={error === 'sin-conexion' ? 'La administración no funciona sin conexión.' : error} />;
  if (!areas) return <div className="h-64 animate-pulse rounded-xl bg-panel/60" />;

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
      <Tarjeta cuerpoClassName="p-0" titulo={<span className="flex items-center gap-2"><MapPin className="size-4 text-atenuado" />Áreas y departamentos ({areas.length})</span>}
        acciones={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-atenuado" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" className="campo h-8 w-40 py-0 pl-8 text-xs" aria-label="Buscar áreas" />
            </div>
            <Boton tamano="sm" onClick={() => setEditando({ id: null, nombre: '', codigo: '', colorHex: COLORES[areas.length % COLORES.length]!, activo: true })}>
              <Plus className="size-4" />Agregar
            </Boton>
          </div>
        }>
        {filtradas.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-atenuado">{areas.length ? 'Ninguna coincide con la búsqueda.' : 'Aún no hay áreas registradas.'}</p>
        ) : (
          <ul className="divide-y divide-borde/50">
            {filtradas.map((a) => (
              <li key={a.id} className={cn('flex items-center gap-3 px-5 py-3', !a.activo && 'opacity-55')}>
                <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: a.colorHex }} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {a.nombre}{!a.activo && <span className="rounded-full bg-panel-2 px-2 py-0.5 text-[10px] text-atenuado">Inactiva</span>}
                  </p>
                  <p className="text-[11px] text-atenuado"><span className="font-mono">{a.codigo}</span>{a.solicitudes ? ` · ${a.solicitudes} solicitud(es)` : ''}</p>
                </div>
                <Boton tamano="sm" variante="secundario" onClick={() => setEditando({ id: a.id, nombre: a.nombre, codigo: a.codigo, colorHex: a.colorHex, activo: a.activo })}>
                  <Pencil className="size-3.5" />Editar
                </Boton>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      {editando ? (
        <Tarjeta titulo={editando.id ? `Editar ${editando.nombre}` : 'Agregar área'}>
          <div className="space-y-4">
            <label className="block"><span className="etiqueta">Nombre *</span>
              <input autoFocus className="campo" maxLength={120} value={editando.nombre} placeholder="Ej.: Facturación"
                onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} /></label>
            <label className="block"><span className="etiqueta">Código</span>
              <input className="campo font-mono uppercase" maxLength={20} value={editando.codigo}
                placeholder={codigoDesdeNombre(editando.nombre) || 'Se genera del nombre'}
                onChange={(e) => setEditando({ ...editando, codigo: e.target.value.toUpperCase() })} />
              <span className="mt-1 block text-[11px] text-atenuado">Opcional: si lo dejas vacío se genera a partir del nombre.</span></label>
            <div>
              <span className="etiqueta">Color</span>
              <div className="flex flex-wrap gap-2">
                {COLORES.map((c) => (
                  <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={editando.colorHex === c} onClick={() => setEditando({ ...editando, colorHex: c })}
                    className={cn('size-7 rounded-full ring-offset-2 ring-offset-panel transition', editando.colorHex === c && 'ring-2 ring-white/80')} style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-teal-500" checked={editando.activo} onChange={(e) => setEditando({ ...editando, activo: e.target.checked })} />
              Activa (se ofrece al crear solicitudes)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Boton variante="secundario" onClick={() => setEditando(null)}>Cancelar</Boton>
              <Boton disabled={guardando} onClick={() => void guardar()}>{guardando && <Loader2 className="size-4 animate-spin" />}Guardar</Boton>
            </div>
          </div>
        </Tarjeta>
      ) : (
        <Tarjeta titulo="¿Para qué sirve?">
          <ul className="space-y-2 text-sm text-atenuado">
            <li>• Al crear una solicitud, el solicitante elige el <b className="text-texto">área o departamento</b> de esta lista.</li>
            <li>• Solo aparecen las áreas activas.</li>
            <li>• Un área que ya tiene solicitudes no se borra: desactívala para dejar de ofrecerla.</li>
          </ul>
        </Tarjeta>
      )}
    </div>
  );
}
