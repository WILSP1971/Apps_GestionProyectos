import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { HORAS_CIERRE_AUTOMATICO } from '@sierraflow/contratos';
import type { Rol } from '../../../compartido/dominio/usuario-actual';
import { db, enTransaccion } from '../../../compartido/infraestructura/base-datos';
import { COMENTARIO_CIERRE_AUTOMATICO } from '../../notificaciones/dominio/plantillas';
import { REPOSITORIO_SOLICITUDES, RepositorioSolicitudes } from '../dominio/solicitud.repositorio';

/**
 * Cierra solas las solicitudes que llevan más de N horas en validación sin respuesta del solicitante
 * (por defecto 24 h; CIERRE_AUTOMATICO_HORAS=0 lo desactiva). Revisa cada 10 minutos.
 * El cierre queda en el historial a nombre de quien entregó a validación, con un comentario que lo
 * identifica, y el solicitante y el equipo reciben la notificación de cierre.
 */
@Injectable()
export class CierreAutomatico implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('CierreAutomatico');
  private intervalo?: ReturnType<typeof setInterval>;
  private primera?: ReturnType<typeof setTimeout>;

  constructor(@Inject(REPOSITORIO_SOLICITUDES) private readonly repo: RepositorioSolicitudes) {}

  private get horas() {
    const v = Number(process.env.CIERRE_AUTOMATICO_HORAS ?? HORAS_CIERRE_AUTOMATICO);
    return Number.isFinite(v) && v >= 0 ? v : HORAS_CIERRE_AUTOMATICO;
  }

  onModuleInit() {
    if (!this.horas || process.env.NODE_ENV === 'test') return;
    this.primera = setTimeout(() => void this.revisar(), 60_000);
    this.intervalo = setInterval(() => void this.revisar(), 10 * 60_000);
  }

  onModuleDestroy() {
    clearTimeout(this.primera);
    clearInterval(this.intervalo);
  }

  /** Devuelve cuántas solicitudes cerró. */
  async revisar(): Promise<number> {
    let cerradas = 0;
    try {
      const { rows } = await db().query(
        `SELECT s.id, h.usuario_id AS "entregadoPor", s.solicitante_id AS "solicitanteId"
           FROM gestion.solicitudes s
           JOIN LATERAL (SELECT fecha, usuario_id FROM gestion.historial_estados
                          WHERE solicitud_id = s.id AND estado_nuevo = 'EN_VALIDACION'
                          ORDER BY fecha DESC LIMIT 1) h ON true
          WHERE s.estado = 'EN_VALIDACION' AND NOT s.eliminado
            AND h.fecha < now() - make_interval(hours => $1::int)
          LIMIT 100`, [Math.round(this.horas)]);
      for (const r of rows as { id: string; entregadoPor: string | null; solicitanteId: string }[]) {
        if (await this.cerrar(r.id, r.entregadoPor ?? r.solicitanteId)) cerradas++;
      }
      if (cerradas) this.log.log(`${cerradas} solicitud(es) cerradas automáticamente tras ${this.horas} h en validación`);
    } catch (e) {
      this.log.warn(`Revisión de cierres automáticos falló: ${(e as Error).message}`);
    }
    return cerradas;
  }

  private async cerrar(id: string, actorId: string): Promise<boolean> {
    try {
      return await enTransaccion(actorId, async () => {
        const s = await this.repo.porId(id);
        if (!s || s.estado !== 'EN_VALIDACION') return false; // otra instancia o el solicitante ya la cerró
        const actor = { id: actorId, roles: ['LIDER'] as Rol[], departamentoId: null };
        s.cambiarEstado('CERRADA', actor, COMENTARIO_CIERRE_AUTOMATICO, { automatico: true });
        await this.repo.guardar(s);
        return true;
      }, { comentarioEstado: COMENTARIO_CIERRE_AUTOMATICO });
    } catch (e) {
      this.log.warn(`No se pudo cerrar ${id}: ${(e as Error).message}`);
      return false;
    }
  }
}
