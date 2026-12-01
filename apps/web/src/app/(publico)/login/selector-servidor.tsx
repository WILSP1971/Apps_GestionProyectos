'use client';

import { CampoServidor, useIntranetObligatoria, useServidores } from '@/componentes/layout/servidor-conexion';

/**
 * Servidor de conexión (lista de la intranet): obligatorio para iniciar sesión. Se guarda como variable
 * de sesión del navegador (IpConexion, PortConexion, BdConexion); las empresas del asistente se piden
 * para ese servidor. En modo demo no se exige.
 */
export function SelectorServidor({ children, requerido = true }: { children: React.ReactNode; requerido?: boolean }) {
  const s = useServidores();
  // INTRANET_OBLIGATORIA=false (temporal): se puede entrar sin servidor si la lista no carga
  const obligatoria = useIntranetObligatoria();
  const exigir = requerido && obligatoria !== false;
  const bloqueado = exigir && !s.elegido;
  return (
    <div className="space-y-3">
      <CampoServidor s={s} obligatorio={exigir} />
      <fieldset disabled={bloqueado} className="space-y-3 disabled:opacity-50" title={bloqueado ? 'Selecciona primero el servidor de conexión' : undefined}>
        {children}
      </fieldset>
      {bloqueado && !!s.lista?.length && <p className="text-xs text-atenuado">Selecciona el servidor de conexión para continuar.</p>}
    </div>
  );
}
