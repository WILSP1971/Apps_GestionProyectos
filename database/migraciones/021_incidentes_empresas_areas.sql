-- =====================================================================
-- 021 · Mesa de ayuda: empresa y área en la solicitud, catálogo de áreas
--   - La solicitud guarda la empresa elegida del catálogo de la intranet (código y nombre).
--   - Áreas/departamentos de prueba (se administran en Configuración → Áreas).
--   - Índice para el cierre automático de solicitudes en validación.
-- =====================================================================
SET search_path TO gestion, public;

ALTER TABLE solicitudes ADD COLUMN IF NOT EXISTS empresa_id     varchar(60);
ALTER TABLE solicitudes ADD COLUMN IF NOT EXISTS empresa_nombre varchar(200);

INSERT INTO departamentos(codigo, nombre, color_hex) VALUES
  ('ADMISIONES',   'Admisiones',   '#0EA5E9'),
  ('CALIDAD',      'Calidad',      '#22C55E'),
  ('FINANCIERA',   'Financiera',   '#EAB308'),
  ('CONTABILIDAD', 'Contabilidad', '#F59E0B'),
  ('URGENCIAS',    'Urgencias',    '#EF4444'),
  ('IMAGENOLOGIA', 'Imagenología', '#8B5CF6'),
  ('FACTURACION',  'Facturación',  '#14B8A6'),
  ('RADICACION',   'Radicación',   '#3B82F6'),
  ('AUDITORIA',    'Auditoría',    '#EC4899'),
  ('LABORATORIO',  'Laboratorio',  '#84CC16')
ON CONFLICT (codigo) DO NOTHING;

-- Frente de la tarea automática de los incidentes
INSERT INTO grupos_trabajo(nombre, descripcion) VALUES ('Diseño', 'Experiencia e interfaz de usuario (UX/UI)')
ON CONFLICT (nombre) DO NOTHING;

CREATE INDEX IF NOT EXISTS ix_historial_validacion
  ON historial_estados(solicitud_id, fecha DESC) WHERE estado_nuevo = 'EN_VALIDACION';
