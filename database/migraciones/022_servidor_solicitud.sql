-- =====================================================================
-- 022 · Servidor de conexión de la solicitud
--   La empresa pertenece al servidor elegido al iniciar sesión: la solicitud guarda ambos.
-- =====================================================================
SET search_path TO gestion, public;

ALTER TABLE solicitudes ADD COLUMN IF NOT EXISTS servidor_ip     varchar(60);
ALTER TABLE solicitudes ADD COLUMN IF NOT EXISTS servidor_nombre varchar(120);
ALTER TABLE solicitudes ADD COLUMN IF NOT EXISTS servidor_puerto integer;
ALTER TABLE solicitudes ADD COLUMN IF NOT EXISTS servidor_bd     varchar(120);

CREATE INDEX IF NOT EXISTS ix_solicitudes_servidor_empresa
  ON solicitudes(servidor_ip, empresa_id) WHERE NOT eliminado;
