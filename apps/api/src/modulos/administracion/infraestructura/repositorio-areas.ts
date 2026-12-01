import { Injectable } from '@nestjs/common';
import { codigoDesdeNombre, type AreaVista, type NuevaArea } from '@sierraflow/contratos';
import { ErrorDominio, NoEncontrado } from '../../../compartido/dominio/errores';
import { db } from '../../../compartido/infraestructura/base-datos';

const SELECT_AREA = `
  SELECT d.id, d.codigo, d.nombre, d.color_hex AS "colorHex", d.activo,
         (SELECT count(*)::int FROM gestion.solicitudes s WHERE s.departamento_id = d.id AND NOT s.eliminado) AS solicitudes
    FROM gestion.departamentos d`;

/** Áreas o departamentos (tabla gestion.departamentos). Usar dentro de enTransaccion() al escribir. */
@Injectable()
export class RepositorioAreas {
  async listar(soloActivas: boolean): Promise<AreaVista[]> {
    const { rows } = await db().query(
      `${SELECT_AREA} WHERE NOT d.eliminado ${soloActivas ? 'AND d.activo' : ''} ORDER BY lower(d.nombre)`);
    return rows;
  }

  async crear(a: NuevaArea): Promise<AreaVista> {
    const codigo = (a.codigo || codigoDesdeNombre(a.nombre)).toUpperCase();
    await this.validar(a.nombre, codigo);
    const { rows: [r] } = await db().query(
      `INSERT INTO gestion.departamentos(codigo, nombre, color_hex, activo) VALUES ($1, $2, coalesce($3, '#14B8A6'), $4) RETURNING id`,
      [codigo, a.nombre.trim(), a.colorHex ?? null, a.activo ?? true]);
    return this.porId(r.id);
  }

  async actualizar(id: string, a: NuevaArea): Promise<AreaVista> {
    const actual = await this.porId(id);
    const codigo = (a.codigo || actual.codigo).toUpperCase();
    await this.validar(a.nombre, codigo, id);
    await db().query(
      `UPDATE gestion.departamentos SET codigo = $2, nombre = $3, color_hex = coalesce($4, color_hex), activo = $5,
              actualizado_en = now(), version = version + 1, seq_cambio = nextval('gestion.seq_sync')
        WHERE id = $1`, [id, codigo, a.nombre.trim(), a.colorHex ?? null, a.activo ?? true]);
    return this.porId(id);
  }

  async porId(id: string): Promise<AreaVista> {
    const { rows: [a] } = await db().query(`${SELECT_AREA} WHERE d.id = $1 AND NOT d.eliminado`, [id]);
    if (!a) throw new NoEncontrado('Área', id);
    return a;
  }

  /** El área existe y está activa (para crear solicitudes). */
  async activa(id: string): Promise<boolean> {
    const { rowCount } = await db().query(`SELECT 1 FROM gestion.departamentos WHERE id = $1 AND activo AND NOT eliminado`, [id]);
    return !!rowCount;
  }

  private async validar(nombre: string, codigo: string, excepto?: string) {
    if (!codigo) throw new ErrorDominio('CODIGO_INVALIDO', 'Indica un código para el área');
    const { rows } = await db().query(
      `SELECT lower(nombre) = lower($1) AS mismo_nombre, codigo = $2 AS mismo_codigo FROM gestion.departamentos
        WHERE (lower(nombre) = lower($1) OR codigo = $2) AND NOT eliminado AND id IS DISTINCT FROM $3::uuid`,
      [nombre.trim(), codigo, excepto ?? null]);
    if (rows.some((r: { mismo_nombre: boolean }) => r.mismo_nombre)) throw new ErrorDominio('AREA_DUPLICADA', `Ya existe un área llamada "${nombre.trim()}"`);
    if (rows.length) throw new ErrorDominio('AREA_DUPLICADA', `Ya existe un área con el código ${codigo}`);
  }
}
