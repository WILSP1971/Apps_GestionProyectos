'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw, Server } from 'lucide-react';
import type { ConfigIntranet, ItemCatalogo } from '@sierraflow/contratos';
import { Boton } from '@/componentes/ui/primitivos';
import { Portal } from '@/componentes/ui/portal';
import { EVENTO_SERVIDOR, guardarServidor, servidorElegido } from '@/modulos/solicitudes/infraestructura/catalogos-organizacion';

const BASE = process.env.NEXT_PUBLIC_API_URL ?? '/api';

let configuracion: Promise<ConfigIntranet> | null = null;
/** Interruptor INTRANET_OBLIGATORIA del servidor (se consulta una vez). Si no responde, se asume obligatoria. */
export function cargarConfigIntranet(): Promise<ConfigIntranet> {
  configuracion ??= fetch(`${BASE}/catalogos/configuracion`, { headers: { Accept: 'application/json' } })
    .then((r) => (r.ok ? (r.json() as Promise<ConfigIntranet>) : { obligatoria: true }))
    .catch(() => ({ obligatoria: true }));
  return configuracion;
}

/** null mientras carga; luego true/false. */
export function useIntranetObligatoria(): boolean | null {
  const [v, setV] = useState<boolean | null>(null);
  useEffect(() => { void cargarConfigIntranet().then((c) => setV(c.obligatoria !== false)); }, []);
  return v;
}

/** Lista de servidores de conexión de la intranet (vía la API) y el elegido en esta sesión. */
export function useServidores() {
  const [lista, setLista] = useState<ItemCatalogo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elegido, setElegido] = useState('');

  const cargar = useCallback(() => {
    setLista(null);
    setError(null);
    const previo = servidorElegido();
    fetch(`${BASE}/catalogos/servidores`, { headers: { Accept: 'application/json' } })
      .then(async (r) => {
        if (r.ok) return r.json() as Promise<ItemCatalogo[]>;
        const cuerpo = await r.json().catch(() => null) as { mensaje?: string; message?: string } | null;
        throw new Error(cuerpo?.mensaje ?? cuerpo?.message ?? `HTTP ${r.status}`);
      })
      .then((datos) => {
        setLista(datos);
        const sigue = previo && datos.find((d) => d.id === previo.ip);
        if (sigue) { setElegido(sigue.id); guardarServidor(sigue); } // refresca puerto/base de datos
        else if (datos.length === 1) { setElegido(datos[0]!.id); guardarServidor(datos[0]!); }
      })
      .catch((e: Error) => { setLista([]); setError(e.message); });
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const elegir = (id: string) => {
    setElegido(id);
    guardarServidor(lista?.find((d) => d.id === id) ?? null);
  };
  return { lista, error, elegido, elegir, recargar: cargar };
}

/** Campo "Servidor de conexión" (lista, carga, error con reintento). */
export function CampoServidor({ s, obligatorio = true }: { s: ReturnType<typeof useServidores>; obligatorio?: boolean }) {
  return (
    <div>
      <label htmlFor="servidor" className="etiqueta">Servidor de conexión {obligatorio && '*'}</label>
      {s.lista === null ? (
        <div className="flex h-11 items-center gap-2 rounded-lg border border-borde bg-panel-2/60 px-3 text-sm text-atenuado">
          <Loader2 className="size-4 animate-spin" />Cargando servidores…
        </div>
      ) : s.lista.length ? (
        <div className="relative">
          <Server className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-atenuado" />
          <select id="servidor" value={s.elegido} onChange={(e) => s.elegir(e.target.value)} className="campo h-11 pl-9">
            <option value="">Selecciona el servidor…</option>
            {s.lista.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p>{s.error ? 'No se pudo cargar la lista de servidores de la intranet.' : 'La intranet no devolvió servidores.'}{' '}
              {obligatorio ? 'Sin servidor no se puede entrar.' : 'Por ahora puedes entrar sin servidor (modo temporal).'}</p>
            {s.error && <p className="mt-0.5 break-words text-amber-200/70">Detalle: {s.error}</p>}
          </div>
          <button type="button" onClick={s.recargar} className="flex shrink-0 items-center gap-1 rounded-md border border-amber-400/40 px-2 py-1 hover:bg-amber-500/10">
            <RefreshCw className="size-3" />Reintentar
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Sin servidor de conexión elegido no se entra: si la sesión está abierta pero el navegador no tiene
 * servidor (otro equipo, se borró el almacenamiento…), una ventana obliga a elegirlo. En modo demo no aplica.
 */
export function GuardaServidor({ modoDemo }: { modoDemo: boolean }) {
  const [falta, setFalta] = useState(false);
  const obligatoria = useIntranetObligatoria();
  useEffect(() => {
    if (modoDemo || !obligatoria) return; // demo o interruptor temporal INTRANET_OBLIGATORIA=false
    const revisar = () => setFalta(!servidorElegido());
    revisar();
    window.addEventListener(EVENTO_SERVIDOR, revisar);
    window.addEventListener('storage', revisar);
    return () => { window.removeEventListener(EVENTO_SERVIDOR, revisar); window.removeEventListener('storage', revisar); };
  }, [modoDemo, obligatoria]);
  if (!falta || !obligatoria) return null;
  return <VentanaServidor />;
}

function VentanaServidor() {
  const s = useServidores();
  return (
    <Portal>
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="titulo-servidor">
        <div className="w-full max-w-md rounded-2xl border border-borde bg-panel p-6 shadow-2xl">
          <span className="grid size-12 place-items-center rounded-xl bg-primario/15 text-teal-200"><Server className="size-6" /></span>
          <h2 id="titulo-servidor" className="mt-4 text-lg font-semibold">Elige el servidor de conexión</h2>
          <p className="mt-1 text-sm text-atenuado">Las empresas y las solicitudes quedan asociadas al servidor que elijas.</p>
          <div className="mt-5"><CampoServidor s={s} /></div>
          <Boton className="mt-5 w-full" disabled={!s.elegido} onClick={() => window.dispatchEvent(new Event(EVENTO_SERVIDOR))}>Continuar</Boton>
        </div>
      </div>
    </Portal>
  );
}
