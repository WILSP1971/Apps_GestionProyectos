import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import type { ConfigIntranet } from '@sierraflow/contratos';
import { Publico } from '../../../compartido/presentacion/decoradores';
import { JwtGuard } from '../../identidad/presentacion/jwt.guard';
import { RepositorioAplicaciones } from '../infraestructura/repositorio-aplicaciones';
import { RepositorioAreas } from '../infraestructura/repositorio-areas';
import { ServicioIntranet } from '../infraestructura/servicio-intranet';

/** Catálogos de lectura para cualquier usuario con sesión (el asistente los guarda para usarlos sin conexión). */
@Controller('catalogos')
@UseGuards(JwtGuard)
export class CatalogosController {
  constructor(
    private readonly aplicaciones: RepositorioAplicaciones,
    private readonly areas: RepositorioAreas,
    private readonly intranet: ServicioIntranet,
  ) {}

  /** Aplicaciones activas con los tipos de requerimiento a los que están asignadas. */
  @Get('aplicaciones')
  listarAplicaciones() {
    return this.aplicaciones.listar(true);
  }

  /** Áreas o departamentos activos (asistente de nueva solicitud). */
  @Get('areas')
  listarAreas() {
    return this.areas.listar(true);
  }

  /** Si el servidor de conexión y la empresa son obligatorios (interruptor INTRANET_OBLIGATORIA). */
  @Publico()
  @Get('configuracion')
  configuracion(): ConfigIntranet {
    return { obligatoria: ServicioIntranet.obligatoria() };
  }

  /** Servidores de conexión de la intranet: se eligen en la pantalla de inicio de sesión (sin sesión todavía). */
  @Publico()
  @Get('servidores')
  servidores() {
    return this.intranet.servidores();
  }

  /** Empresas de la intranet para el servidor elegido al iniciar sesión (ip, puerto y base de datos). */
  @Get('empresas')
  empresas(@Query('ip') ip?: string, @Query('puerto') puerto?: string, @Query('bd') bd?: string) {
    const p = Number(puerto);
    return this.intranet.empresas({ ip: ip?.slice(0, 60) || null, puerto: Number.isInteger(p) && p > 0 ? p : null, bd: bd?.slice(0, 120) || null });
  }
}
