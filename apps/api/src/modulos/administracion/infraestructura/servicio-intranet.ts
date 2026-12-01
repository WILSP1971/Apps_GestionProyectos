import { Injectable, Logger } from '@nestjs/common';
import { normalizarCatalogo, type ItemCatalogo } from '@sierraflow/contratos';
import { ErrorDominio } from '../../../compartido/dominio/errores';

/**
 * Catálogos de la intranet (ApiCampbell): servidores de conexión y empresas.
 * Se consultan desde la API (no desde el navegador) para evitar CORS y no exponer credenciales.
 *
 *  - obtener-servidores: se usa en la pantalla de inicio de sesión.
 *  - obtener-empresas: con el usuario de prueba y el servidor elegido al iniciar sesión.
 * Cada petición lleva la cabecera x-api-key (INTRANET_API_KEY en el .env; nunca en el repositorio).
 * La lista de servidores trae también credenciales de base de datos: aquí solo se devuelven
 * Ip_Conexion (id) y Descripcion (nombre), nunca usuario ni clave.
 *
 * Provisional: usuario de prueba por defecto, reemplazable en el .env:
 *   INTRANET_API_KEY (obligatoria), INTRANET_API_URL, INTRANET_USUARIO, INTRANET_CLAVE, INTRANET_IP (servidor si no se eligió), INTRANET_EMPRESAS_METODO (GET | POST)
 */
@Injectable()
export class ServicioIntranet {
  private readonly log = new Logger('Intranet');
  private readonly cache = new Map<string, { hasta: number; datos: ItemCatalogo[] }>();

  private get base() {
    return (process.env.INTRANET_API_URL ?? 'https://appsintranet.esculapiosis.com/ApiCampbell/api').replace(/\/+$/, '');
  }

  /** Interruptor temporal: INTRANET_OBLIGATORIA=false permite entrar y crear solicitudes sin servidor ni empresa. */
  static obligatoria(): boolean {
    return (process.env.INTRANET_OBLIGATORIA ?? 'true').trim().toLowerCase() !== 'false';
  }

  servidores(): Promise<ItemCatalogo[]> {
    return this.enCache('servidores', async () => normalizarCatalogo(await this.pedir(`${this.base}/Usuarios/obtener-servidores`)));
  }

  /**
   * Empresas del servidor de conexión de la sesión. Los nombres exactos de los parámetros de la intranet
   * no están documentados: se envían las variantes conocidas (las sobrantes se ignoran del otro lado).
   */
  empresas(servidor: { ip?: string | null; puerto?: number | null; bd?: string | null }): Promise<ItemCatalogo[]> {
    const ip = servidor.ip || process.env.INTRANET_IP || '';
    if (!ip) throw new ErrorDominio('SIN_SERVIDOR', 'Elige el servidor de conexión para ver sus empresas');
    const puerto = servidor.puerto ? String(servidor.puerto) : '';
    const bd = servidor.bd ?? '';
    const url = `${this.base}/Usuarios/obtener-empresas`;
    const metodo = (process.env.INTRANET_EMPRESAS_METODO ?? '').toUpperCase();
    return this.enCache(`empresas:${ip}:${puerto}:${bd}`, async () => {
      const campos: Record<string, string> = {
        Ip_Conexion: ip, IpConexion: ip, Puerto: puerto, PortConexion: puerto, BaseDatos: bd, BdConexion: bd,
        Username: this.usuario, PassWordUsu: this.clave, usuario: this.usuario, password: this.clave,
      };
      const porGet = () => this.pedir(`${url}?${new URLSearchParams(campos)}`);
      const porPost = () => this.pedir(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(campos) });
      if (metodo === 'POST') return normalizarCatalogo(await porPost());
      if (metodo === 'GET') return normalizarCatalogo(await porGet());
      // Sin configurar: se prueba GET y, si el servicio no lo acepta, POST con JSON
      try {
        return normalizarCatalogo(await porGet());
      } catch (e) {
        if (e instanceof ErrorHttp && [400, 404, 405, 415].includes(e.estado)) return normalizarCatalogo(await porPost());
        throw e;
      }
    });
  }

  private get usuario() { return process.env.INTRANET_USUARIO ?? 'vfranco'; }
  private get clave() { return process.env.INTRANET_CLAVE ?? '1508'; }

  private async enCache(clave: string, cargar: () => Promise<ItemCatalogo[]>): Promise<ItemCatalogo[]> {
    const c = this.cache.get(clave);
    if (c && c.hasta > Date.now()) return c.datos;
    try {
      const datos = await cargar();
      // 10 minutos si trajo datos; una lista vacía se vuelve a pedir en 1 minuto
      this.cache.set(clave, { hasta: Date.now() + (datos.length ? 600_000 : 60_000), datos });
      return datos;
    } catch (e) {
      if (c) return c.datos; // la intranet no responde: se usa la última lista conocida
      this.log.warn(`No se pudo consultar ${clave}: ${(e as Error).message}`);
      throw new ErrorDominio('INTRANET_NO_DISPONIBLE', 'No se pudo consultar la intranet. Intenta de nuevo en unos minutos.');
    }
  }

  private async pedir(url: string, init: RequestInit = {}): Promise<unknown> {
    const clave = process.env.INTRANET_API_KEY;
    const r = await fetch(url, {
      ...init,
      headers: { Accept: 'application/json', ...(clave ? { 'x-api-key': clave } : {}), ...init.headers },
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new ErrorHttp(r.status, `HTTP ${r.status}`);
    const texto = await r.text();
    try { return JSON.parse(texto); } catch { throw new ErrorHttp(502, 'La intranet no devolvió JSON'); }
  }
}

class ErrorHttp extends Error {
  constructor(readonly estado: number, mensaje: string) { super(mensaje); }
}
