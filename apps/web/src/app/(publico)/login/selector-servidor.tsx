'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Server } from 'lucide-react';
import type { ItemCatalogo } from '@sierraflow/contratos';
import { guardarServidor, servidorElegido } from '@/modulos/solicitudes/infraestructura/catalogos-organizacion';

const BASE = process.env.NEXT_PUBLIC_API_URL ?? '/api';

/**
 * Servidor de conexión (lista de la intranet). Se elige antes de iniciar sesión y queda guardado en
 * el navegador; las empresas del asistente de solicitudes se piden para ese servidor.
 * Si la lista no se puede cargar, el inicio de sesión no se bloquea.
 */
export function SelectorServidor({ children }: { children: React.ReactNode }) {
  const [lista, setLista] = useState<ItemCatalogo[] | null>(null);
  const [error, setError] = useState(false);
  const [elegido, setElegido] = useState('');

  useEffect(() => {
    const previo = servidorElegido();
    fetch(`${BASE}/catalogos/servidores`, { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? (r.json() as Promise<ItemCatalogo[]>) : Promise.reject(new Error(String(r.status)))))
      .then((datos) => {
        setLista(datos);
        if (previo && datos.some((d) => d.id === previo.id)) setElegido(previo.id);
        else if (datos.length === 1) { setElegido(datos[0]!.id); guardarServidor(datos[0]!); }
      })
      .catch(() => { setLista([]); setError(true); });
  }, []);

  const elegir = (id: string) => {
    setElegido(id);
    guardarServidor(lista?.find((d) => d.id === id) ?? null);
  };
  const bloqueado = !!lista?.length && !elegido;

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="servidor" className="etiqueta">Servidor de conexión {!!lista?.length && '*'}</label>
        {lista === null ? (
          <div className="flex h-11 items-center gap-2 rounded-lg border border-borde bg-panel-2/60 px-3 text-sm text-atenuado">
            <Loader2 className="size-4 animate-spin" />Cargando servidores…
          </div>
        ) : lista.length ? (
          <div className="relative">
            <Server className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-atenuado" />
            <select id="servidor" value={elegido} onChange={(e) => elegir(e.target.value)} className="campo h-11 pl-9">
              <option value="">Selecciona el servidor…</option>
              {lista.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
        ) : (
          <p className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            {error ? 'No se pudo cargar la lista de servidores de la intranet. Puedes iniciar sesión igualmente.' : 'La intranet no devolvió servidores.'}
          </p>
        )}
      </div>
      <fieldset disabled={bloqueado} className="space-y-3 disabled:opacity-50" title={bloqueado ? 'Selecciona primero el servidor de conexión' : undefined}>
        {children}
      </fieldset>
      {bloqueado && <p className="text-xs text-atenuado">Selecciona el servidor de conexión para continuar.</p>}
    </div>
  );
}
