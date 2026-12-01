import { z } from 'zod';

/** Área o departamento de la organización (Configuración → Áreas). */
export interface AreaVista {
  id: string;
  codigo: string;
  nombre: string;
  colorHex: string;
  activo: boolean;
  /** Solicitudes que la usan (no se puede borrar, solo desactivar) */
  solicitudes?: number;
}

export const esquemaArea = z.object({
  nombre: z.string().trim().min(2, 'Mínimo 2 caracteres').max(120),
  codigo: z.string().trim().max(20).regex(/^[A-Z0-9_-]*$/i, 'Solo letras, números, guion y guion bajo').optional().or(z.literal('')),
  colorHex: z.string().regex(/^#[0-9a-f]{6}$/i, 'Color #RRGGBB').optional(),
  activo: z.boolean().default(true),
});
export type NuevaArea = z.input<typeof esquemaArea>;

/** Código por defecto a partir del nombre: "Imagenología" → "IMAGENOLOGIA". */
export function codigoDesdeNombre(nombre: string): string {
  return nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);
}
