'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { toast } from 'sonner';
import { AlertCircle, AppWindow, Building2, CopyCheck, FolderKanban, Info, MapPin, Paperclip, Save, Send, Sparkles, X } from 'lucide-react';
import {
  aplicacionesPara, DESCRIPCION_TIPO, esquemaNuevaSolicitud, ETIQUETA_PRIORIDAD, ETIQUETA_TIPO, PRIORIDADES, tamanoLegible, TIPOS_SOLICITUD,
  esIncidente, type AplicacionVista, type AreaVista, type ItemCatalogo, type NuevaSolicitud, type TipoSolicitud,
} from '@sierraflow/contratos';
import { dbLocal } from '@/lib/offline/db';
import { cn } from '@/lib/utils';
import { Boton, Tarjeta } from '@/componentes/ui/primitivos';
import { useActor, useUsuario } from '@/componentes/layout/proveedores';
import { fuenteDemo as proyectosDemo } from '@/modulos/proyectos/infraestructura/fuente-proyectos';
import { motorSync } from '@/lib/offline/sync/motor-sync';
import { encolarAdjuntosSolicitud } from '@/modulos/adjuntos/aplicacion/cola-adjuntos';
import { SelectorAdjuntos } from '@/modulos/adjuntos/ui/selector-adjuntos';
import { IconoAdjunto } from '@/modulos/adjuntos/ui/icono-adjunto';
import { buscarSimilares, crearSolicitud } from '../aplicacion/casos-uso';
import { obtenerAplicaciones } from '../infraestructura/catalogo-aplicaciones';
import { obtenerAreas, obtenerEmpresas, servidorElegido } from '../infraestructura/catalogos-organizacion';
import { useIntranetObligatoria } from '@/componentes/layout/servidor-conexion';
import { InsigniaPrioridad } from './insignias';

type Formulario = z.input<typeof esquemaNuevaSolicitud>;
type Form = UseFormReturn<Formulario>;

interface Paso { titulo: string; campos: readonly (keyof Formulario)[] }
const PASO_INFORMACION: Paso = { titulo: 'Información básica', campos: ['titulo', 'tipo', 'aplicacionId', 'descripcion'] };
/** Los incidentes se registran en un solo paso; el resto pasa por prioridad/detalle y revisión. */
const pasosPara = (tipo: TipoSolicitud): Paso[] => (esIncidente(tipo) ? [PASO_INFORMACION] : [
  PASO_INFORMACION,
  { titulo: 'Prioridad y detalle técnico', campos: ['prioridad', 'fechaDeseada', 'justificacion'] },
  { titulo: 'Revisión y envío', campos: [] },
]);

const CLAVE_BORRADOR = 'borrador-nueva-solicitud';

const VALORES_INICIALES: Formulario = {
  titulo: '', descripcion: '', objetivos: '', justificacion: '', tipo: 'NUEVO', prioridad: 'MEDIA', aplicacionId: null,
  fechaDeseada: '', tecnologias: [], criterios: [], departamentoId: null, empresaId: null, empresaNombre: null, enviar: false,
};

function Error({ mensaje }: { mensaje?: string }) {
  return mensaje ? <p className="error-campo flex items-center gap-1"><AlertCircle className="size-3" />{mensaje}</p> : null;
}

function Segmentado<T extends string>({ opciones, valor, etiquetas, onChange }: { opciones: readonly T[]; valor: T; etiquetas: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-lg border border-borde bg-fondo/60 p-1" role="radiogroup">
      {opciones.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={valor === o} onClick={() => onChange(o)}
          className={cn('rounded-md px-3 py-1.5 text-xs font-medium transition',
            valor === o ? 'bg-primario text-slate-950' : 'text-atenuado hover:bg-panel-2 hover:text-texto')}>
          {etiquetas[o]}
        </button>
      ))}
    </div>
  );
}

function Stepper({ pasos, actual, irA }: { pasos: Paso[]; actual: number; irA: (i: number) => void }) {
  return (
    <ol className="mb-8 grid gap-2" style={{ gridTemplateColumns: `repeat(${pasos.length}, minmax(0, 1fr))` }}>
      {pasos.map((p, i) => (
        <li key={p.titulo}>
          <button type="button" disabled={i > actual} onClick={() => irA(i)} className="group w-full text-left disabled:cursor-default">
            <div className={cn('h-1 rounded-full transition', i <= actual ? 'bg-primario' : 'bg-borde')} />
            <p className={cn('mt-2 text-[11px] font-medium uppercase tracking-wide', i === actual ? 'text-primario' : 'text-atenuado')}>Paso {i + 1}</p>
            <p className={cn('hidden text-xs sm:block', i === actual ? 'text-texto' : 'text-atenuado')}>{p.titulo}</p>
          </button>
        </li>
      ))}
    </ol>
  );
}

function PasoInformacion({ form, aplicaciones, archivos, setArchivos, errorAplicacion, areas, empresas, errores, servidor, recargarEmpresas, empresaObligatoria }: {
  form: Form; aplicaciones: AplicacionVista[] | null; archivos: File[]; setArchivos: (a: File[]) => void; errorAplicacion?: string;
  areas: AreaVista[] | null; empresas: { datos: ItemCatalogo[]; error?: string } | null; errores: { area?: string; empresa?: string };
  servidor: string | null; recargarEmpresas: () => void; empresaObligatoria: boolean;
}) {
  const { register, watch, setValue, formState: { errors } } = form;
  const tipo = watch('tipo');
  const opciones = aplicacionesPara(tipo, aplicaciones ?? []);
  const elegirTipo = (v: Formulario['tipo']) => {
    setValue('tipo', v, { shouldDirty: true });
    // La aplicación elegida puede no estar asignada al nuevo tipo
    if (!aplicacionesPara(v, aplicaciones ?? []).some((a) => a.id === form.getValues('aplicacionId'))) setValue('aplicacionId', null, { shouldDirty: true });
  };
  return (
    <div className="space-y-5">
      <div>
        <label className="etiqueta" htmlFor="titulo">Título de la solicitud *</label>
        <input id="titulo" className="campo" placeholder="Ej.: Integración API Pagos Regionales (COP/USD)" {...register('titulo')} />
        <Error mensaje={errors.titulo?.message} />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <span className="etiqueta">Tipo de requerimiento *</span>
          <Segmentado opciones={TIPOS_SOLICITUD} etiquetas={ETIQUETA_TIPO} valor={tipo} onChange={elegirTipo} />
          <p className="mt-1.5 text-[11px] text-atenuado">{DESCRIPCION_TIPO[tipo]}</p>
        </div>
        <div>
          <label className="etiqueta" htmlFor="aplicacionId">Aplicación {opciones.length > 0 && '*'}</label>
          {aplicaciones === null ? <div className="h-10 animate-pulse rounded-lg bg-panel-2/60" /> : opciones.length ? (
            <div className="relative">
              <AppWindow className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-atenuado" />
              <select id="aplicacionId" className={cn('campo pl-9', errorAplicacion && 'border-red-500/60')} value={watch('aplicacionId') ?? ''}
                onChange={(e) => setValue('aplicacionId', e.target.value || null, { shouldDirty: true })}>
                <option value="">Selecciona la aplicación…</option>
                {opciones.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
              </select>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-borde px-3 py-2.5 text-xs text-atenuado">
              No hay aplicaciones asignadas al tipo <b className="text-texto">{ETIQUETA_TIPO[tipo]}</b>. Puedes continuar; el administrador las registra en Usuarios y equipos → Aplicaciones.
            </p>
          )}
          <Error mensaje={errorAplicacion} />
          {(() => { const app = opciones.find((a) => a.id === watch('aplicacionId')); return app?.descripcion ? <p className="mt-1.5 text-[11px] text-atenuado">{app.descripcion}</p> : null; })()}
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <label className="etiqueta" htmlFor="empresaId">
            Empresa {empresaObligatoria && '*'}{servidor && <span className="ml-1 font-normal normal-case text-atenuado">· servidor {servidor}</span>}
          </label>
          {empresas === null ? <div className="h-10 animate-pulse rounded-lg bg-panel-2/60" /> : empresas.datos.length ? (
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-atenuado" />
              <select id="empresaId" className={cn('campo pl-9', errores.empresa && 'border-red-500/60')} value={watch('empresaId') ?? ''}
                onChange={(e) => {
                  const emp = empresas.datos.find((x) => x.id === e.target.value);
                  setValue('empresaId', emp?.id ?? null, { shouldDirty: true });
                  setValue('empresaNombre', emp?.nombre ?? null, { shouldDirty: true });
                }}>
                <option value="">Selecciona la empresa…</option>
                {empresas.datos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </select>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-lg border border-dashed border-amber-500/40 px-3 py-2.5 text-xs text-amber-200">
              <p className="min-w-0 flex-1">No se pudo cargar la lista de empresas de la intranet{empresas.error ? ` (${empresas.error})` : ''}.</p>
              <button type="button" onClick={recargarEmpresas} className="shrink-0 rounded-md border border-amber-400/40 px-2 py-0.5 hover:bg-amber-500/10">Reintentar</button>
            </div>
          )}
          <Error mensaje={errores.empresa} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="departamentoId">Área / departamento *</label>
          {areas === null ? <div className="h-10 animate-pulse rounded-lg bg-panel-2/60" /> : (
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-atenuado" />
              <select id="departamentoId" className={cn('campo pl-9', errores.area && 'border-red-500/60')} value={watch('departamentoId') ?? ''}
                onChange={(e) => setValue('departamentoId', e.target.value || null, { shouldDirty: true })}>
                <option value="">{areas.length ? 'Selecciona el área…' : 'No hay áreas registradas'}</option>
                {areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
              </select>
            </div>
          )}
          <Error mensaje={errores.area} />
        </div>
      </div>
      <div>
        <label className="etiqueta" htmlFor="descripcion">Descripción detallada *</label>
        <textarea id="descripcion" rows={5} className="campo resize-y" placeholder="¿Qué se necesita y para quién? Describe el contexto y el problema actual." {...register('descripcion')} />
        <Error mensaje={errors.descripcion?.message} />
      </div>
      <div>
        <span className="etiqueta">Adjuntar documentos <span className="text-atenuado">(capturas, PDF, formatos, ejemplos)</span></span>
        <SelectorAdjuntos archivos={archivos} alCambiar={setArchivos} />
      </div>
    </div>
  );
}

function PasoDetalle({ form }: { form: Form }) {
  const { register, watch, setValue } = form;
  return (
    <div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <span className="etiqueta">Prioridad sugerida *</span>
          <Segmentado opciones={PRIORIDADES} etiquetas={ETIQUETA_PRIORIDAD} valor={watch('prioridad')} onChange={(v) => setValue('prioridad', v, { shouldDirty: true })} />
          <p className="mt-1.5 text-[11px] text-atenuado">El líder técnico la confirma o ajusta al revisar la solicitud.</p>
        </div>
        <div>
          <label className="etiqueta" htmlFor="fechaDeseada">Fecha sugerida de entrega</label>
          <input id="fechaDeseada" type="date" className="campo" min={new Date().toISOString().slice(0, 10)} {...register('fechaDeseada')} />
        </div>
      </div>
      <div>
        <label className="etiqueta" htmlFor="justificacion">Justificación / impacto en el negocio</label>
        <textarea id="justificacion" rows={3} className="campo resize-y" placeholder="¿Por qué es importante ahora? ¿Qué pasa si no se hace?" {...register('justificacion')} />
      </div>
    </div>
  );
}

function PasoRevision({ valores, aplicacion, area, archivos }: { valores: Formulario; aplicacion?: AplicacionVista; area?: AreaVista; archivos: File[] }) {
  const fila = (etiqueta: string, valor: React.ReactNode) => (
    <div className="grid grid-cols-3 gap-4 border-b border-borde/50 py-2.5 text-sm last:border-0">
      <dt className="text-atenuado">{etiqueta}</dt><dd className="col-span-2">{valor || '—'}</dd>
    </div>
  );
  return (
    <dl>
      {fila('Título', valores.titulo)}
      {fila('Tipo', ETIQUETA_TIPO[valores.tipo])}
      {fila('Empresa', valores.empresaNombre)}
      {fila('Área / departamento', area?.nombre)}
      {fila('Aplicación', aplicacion?.nombre)}
      {fila('Prioridad sugerida', <InsigniaPrioridad prioridad={valores.prioridad} />)}
      {fila('Fecha sugerida de entrega', valores.fechaDeseada)}
      {fila('Descripción', <span className="whitespace-pre-line">{valores.descripcion}</span>)}
      {fila('Justificación', valores.justificacion)}
      {fila('Adjuntos', archivos.length ? (
        <ul className="space-y-1">{archivos.map((f) => (
          <li key={`${f.name}-${f.size}`} className="flex items-center gap-2"><IconoAdjunto nombre={f.name} mime={f.type} className="size-6" />{f.name}
            <span className="text-xs text-atenuado">{tamanoLegible(f.size)}</span></li>
        ))}</ul>
      ) : null)}
    </dl>
  );
}

export function AsistenteNuevaSolicitud() {
  const [paso, setPaso] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [similares, setSimilares] = useState<Awaited<ReturnType<typeof buscarSimilares>>>([]);
  const { modoDemo } = useUsuario();
  const [aplicaciones, setAplicaciones] = useState<AplicacionVista[] | null>(null);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [errorAplicacion, setErrorAplicacion] = useState<string | undefined>();
  const [areas, setAreas] = useState<AreaVista[] | null>(null);
  const [empresas, setEmpresas] = useState<{ datos: ItemCatalogo[]; error?: string } | null>(null);
  const [errores, setErrores] = useState<{ area?: string; empresa?: string }>({});
  const servidor = modoDemo ? null : servidorElegido();
  const intranetObligatoria = useIntranetObligatoria();
  const cargarEmpresas = () => {
    setEmpresas(null);
    obtenerEmpresas(modoDemo).then(setEmpresas).catch((e) => setEmpresas({ datos: [], error: (e as Error).message }));
  };
  const actor = useActor();
  const router = useRouter();
  const params = useSearchParams();
  // Regla 2: creada desde un proyecto (/solicitudes/nueva?proyecto=<id>&pcodigo=…&pnombre=…)
  const proyecto = params.get('proyecto')
    ? { id: params.get('proyecto')!, codigo: params.get('pcodigo'), nombre: params.get('pnombre') }
    : null;
  const form = useForm<Formulario>({ resolver: zodResolver(esquemaNuevaSolicitud), defaultValues: VALORES_INICIALES, mode: 'onTouched' });
  const titulo = form.watch('titulo');
  const aplicacionId = form.watch('aplicacionId');

  // Catálogo de aplicaciones (se guarda en el navegador para crear solicitudes sin conexión)
  useEffect(() => { obtenerAplicaciones(modoDemo).then(setAplicaciones).catch(() => setAplicaciones([])); }, [modoDemo]);
  useEffect(() => { if (aplicacionId) setErrorAplicacion(undefined); }, [aplicacionId]);
  // Áreas (Configuración → Áreas) y empresas de la intranet
  useEffect(() => {
    obtenerAreas(modoDemo).then(setAreas).catch(() => setAreas([]));
    cargarEmpresas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modoDemo]);
  const departamentoId = form.watch('departamentoId');
  const empresaId = form.watch('empresaId');
  useEffect(() => { setErrores((e) => ({ ...e, ...(departamentoId ? { area: undefined } : {}), ...(empresaId ? { empresa: undefined } : {}) })); }, [departamentoId, empresaId]);
  const tipoActual = form.watch('tipo');
  const pasos = pasosPara(tipoActual);
  const ultimo = paso >= pasos.length - 1;
  // Al cambiar a Incidente desde un paso posterior, se vuelve al primero (es el único)
  useEffect(() => { if (paso > pasos.length - 1) setPaso(pasos.length - 1); }, [paso, pasos.length]);

  // Restaura el borrador guardado en este equipo (sobrevive a recargas y a la falta de red)
  useEffect(() => {
    dbLocal.meta.get(CLAVE_BORRADOR).then((b) => {
      const v = b?.valor as Partial<Formulario> | undefined;
      const tieneContenido = !!(v?.titulo?.trim() || v?.descripcion?.trim() || v?.objetivos?.trim() || v?.criterios?.length);
      if (v && tieneContenido) {
        // Borradores anteriores al cambio de tipos (Funcional, Técnica, Cambio)
        const previo = String(v.tipo ?? '');
        const tipo: Formulario['tipo'] = (TIPOS_SOLICITUD as readonly string[]).includes(previo)
          ? (previo as Formulario['tipo']) : previo === 'FUNCIONAL' ? 'NUEVO' : 'MEJORA';
        form.reset({ ...VALORES_INICIALES, ...v, tipo });
        toast.info('Se restauró tu borrador sin enviar');
      }
    });
  }, [form]);

  // Autoguardado
  useEffect(() => {
    const sub = form.watch((v) => { dbLocal.meta.put({ clave: CLAVE_BORRADOR, valor: v }); });
    return () => sub.unsubscribe();
  }, [form]);

  // Detección de duplicados (local, funciona offline)
  useEffect(() => {
    const t = setTimeout(() => buscarSimilares(titulo ?? '').then(setSimilares), 400);
    return () => clearTimeout(t);
  }, [titulo]);

  /** Si el tipo tiene aplicaciones en el catálogo, elegir una es obligatorio. */
  const validarAplicacion = () => {
    // Obligatoria: si el tipo no tiene aplicaciones asignadas, no se puede grabar hasta que el administrador las asigne
    const hay = aplicacionesPara(form.getValues('tipo'), aplicaciones ?? []).length > 0;
    const falta = !form.getValues('aplicacionId');
    setErrorAplicacion(falta ? (hay || aplicaciones === null ? 'Selecciona la aplicación sobre la que trata la solicitud'
      : 'No hay aplicaciones asignadas a este tipo de requerimiento: pide al administrador que las asigne en Administración → Aplicaciones') : undefined);
    return !falta;
  };

  /** Empresa y área obligatorias. */
  const validarOrganizacion = () => {
    const e = {
      area: form.getValues('departamentoId') ? undefined : 'Selecciona el área o departamento',
      // Con INTRANET_OBLIGATORIA=false (temporal) la empresa solo se exige si la lista cargó
      empresa: form.getValues('empresaId') ? undefined
        : empresas?.datos.length ? 'Selecciona la empresa'
        : intranetObligatoria === false ? undefined : 'Sin la lista de empresas no se puede grabar: pulsa Reintentar',
    };
    setErrores(e);
    return !e.area && !e.empresa;
  };

  const siguiente = async () => {
    const ok = await form.trigger(pasos[paso]!.campos as (keyof Formulario)[]);
    if (ok && (paso !== 0 || (validarAplicacion() && validarOrganizacion()))) setPaso((p) => p + 1);
  };

  const guardar = (enviar: boolean) => form.handleSubmit(async (v) => {
    if (!validarAplicacion()) { setPaso(0); toast.error('Selecciona la aplicación'); return; }
    if (!validarOrganizacion()) { setPaso(0); toast.error('Completa la empresa y el área'); return; }
    setEnviando(true);
    try {
      // El orden se renumera aquí para que quede consecutivo aunque se hayan quitado criterios
      const criterios = (v.criterios ?? []).map((c, i) => ({ ...c, orden: i + 1, cumplido: false }));
      const app = aplicaciones?.find((a) => a.id === v.aplicacionId);
      const area = areas?.find((a) => a.id === v.departamentoId);
      const id = await crearSolicitud(
        { ...(v as NuevaSolicitud), aplicacionId: app?.id ?? null, criterios, enviar, ...(proyecto ? { proyectoId: proyecto.id } : {}),
          // El modo demo usa áreas de ejemplo (sin UUID): no se envían al servidor
          departamentoId: modoDemo ? null : v.departamentoId ?? null,
          // Servidor de conexión de la sesión: la empresa (y por tanto la solicitud) pertenece a él
          servidorIp: servidor?.ip ?? null, servidorNombre: servidor?.nombre ?? null,
          servidorPuerto: servidor?.puerto ?? null, servidorBd: servidor?.baseDatos ?? null },
        actor, proyecto ?? undefined, app, area);
      if (proyecto && modoDemo) await proyectosDemo.vincular(proyecto.id, [id], []).catch(() => undefined);
      // Los adjuntos esperan en el navegador y se suben en cuanto la solicitud llega al servidor
      if (archivos.length) {
        await encolarAdjuntosSolicitud(id, archivos, actor, modoDemo);
        if (!modoDemo) motorSync.programar(400);
      }
      await dbLocal.meta.delete(CLAVE_BORRADOR);
      toast.success(enviar
        ? navigator.onLine ? 'Solicitud enviada para revisión' : 'Guardada sin conexión: se enviará al reconectar'
        : 'Borrador guardado');
      router.push(`/solicitudes/${id}`);
    } catch (e) {
      toast.error((e as Error).message);
      setEnviando(false);
    }
  }, () => toast.error('Revisa los campos marcados'))();

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <Tarjeta>
        {proyecto && (
          <div className="mb-5 flex items-center gap-3 rounded-lg border border-primario/40 bg-primario/10 px-4 py-3 text-sm">
            <FolderKanban className="size-5 shrink-0 text-primario" />
            <p className="flex-1">Esta solicitud quedará dentro del proyecto{' '}
              <b>{proyecto.codigo ? `${proyecto.codigo} · ` : ''}{proyecto.nombre ?? 'seleccionado'}</b>.</p>
            <button type="button" onClick={() => router.replace('/solicitudes/nueva')} className="rounded p-1 text-atenuado hover:text-texto"
              aria-label="Crear sin proyecto"><X className="size-4" /></button>
          </div>
        )}
        {!proyecto && form.watch('tipo') === 'NUEVO' && (
          <div className="mb-5 flex items-start gap-3 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs text-sky-100">
            <Info className="mt-0.5 size-4 shrink-0" />
            <p>Los requerimientos <b>nuevos</b> se gestionan dentro de un proyecto: el líder técnico lo asociará a uno antes de asignar el equipo.</p>
          </div>
        )}
        {esIncidente(tipoActual) && (
          <div className="mb-5 flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
            <Info className="mt-0.5 size-4 shrink-0" />
            <p>Los <b>incidentes</b> se registran en un solo paso. Al asignarlos se crea su tarea automáticamente y, cuando el ingeniero la complete, te llegará para validar y cerrar.</p>
          </div>
        )}
        {pasos.length > 1 && <Stepper pasos={pasos} actual={paso} irA={setPaso} />}
        <h2 className="mb-5 text-lg font-semibold">{pasos[paso]!.titulo}</h2>
        <form onSubmit={(e) => e.preventDefault()} noValidate>
          {paso === 0 && <PasoInformacion form={form} aplicaciones={aplicaciones} archivos={archivos} setArchivos={setArchivos} errorAplicacion={errorAplicacion}
            areas={areas} empresas={empresas} errores={errores} servidor={servidor?.nombre ?? null} recargarEmpresas={cargarEmpresas}
            empresaObligatoria={intranetObligatoria !== false || !!empresas?.datos.length} />}
          {paso === 1 && pasos.length > 1 && <PasoDetalle form={form} />}
          {paso === 2 && pasos.length > 2 && (
            <PasoRevision valores={form.getValues()} aplicacion={aplicaciones?.find((a) => a.id === aplicacionId)}
              area={areas?.find((a) => a.id === departamentoId)} archivos={archivos} />
          )}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-borde pt-5">
            <Link href="/mis-solicitudes" className="text-sm text-atenuado hover:text-texto">Cancelar</Link>
            <div className="flex gap-2">
              {paso > 0 && <Boton type="button" variante="fantasma" onClick={() => setPaso((p) => p - 1)}>Atrás</Boton>}
              {!ultimo ? (
                <Boton type="button" onClick={siguiente}>Siguiente</Boton>
              ) : esIncidente(tipoActual) ? (
                <Boton type="button" disabled={enviando} onClick={() => guardar(true)}><Send className="size-4" /> Enviar solicitud</Boton>
              ) : (
                <>
                  <Boton type="button" variante="secundario" disabled={enviando} onClick={() => guardar(false)}><Save className="size-4" /> Guardar borrador</Boton>
                  <Boton type="button" disabled={enviando} onClick={() => guardar(true)}><Send className="size-4" /> Enviar solicitud</Boton>
                </>
              )}
            </div>
          </div>
        </form>
      </Tarjeta>

      <aside className="space-y-4">
        {similares.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
            <p className="flex items-center gap-2 text-sm font-medium text-amber-200"><CopyCheck className="size-4" /> Posibles solicitudes similares</p>
            <ul className="mt-3 space-y-2">
              {similares.map((s) => (
                <li key={s.id}>
                  <Link href={`/solicitudes/${s.id}`} target="_blank" className="block rounded-lg bg-fondo/50 p-2 text-xs hover:bg-fondo">
                    <span className="font-mono text-sky-300">{s.codigo}</span> · {s.titulo}
                    <span className="ml-1 text-amber-300">({Math.round(s.similitud * 100)}%)</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-amber-200/70">Revísalas antes de enviar para evitar duplicados.</p>
          </div>
        )}
        <div className="rounded-xl border border-borde bg-panel/60 p-4 text-sm">
          <p className="flex items-center gap-2 font-medium"><Sparkles className="size-4 text-primario" /> Consejos</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-atenuado">
            <li>Un buen título dice <em>qué</em> y <em>para quién</em>.</li>
            <li>En un incidente, describe qué pasó, desde cuándo y a quién afecta.</li>
            <li>Tu avance se guarda solo en este equipo, incluso sin conexión.</li>
            <li className="flex gap-1"><Paperclip className="mt-0.5 size-3 shrink-0" />Adjunta capturas o documentos: se suben al enviar (o al reconectar).</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
