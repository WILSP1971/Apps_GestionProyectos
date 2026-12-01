-- =====================================================================
-- 023 · Se retira la integración con la intranet (servidor de conexión y empresas)
--   Las solicitudes ya no se asocian a empresa ni a servidor: se eliminan las columnas
--   que agregaron las migraciones 021 y 022.
-- =====================================================================
SET search_path TO gestion, public;

DROP INDEX IF EXISTS ix_solicitudes_servidor_empresa;
ALTER TABLE solicitudes DROP COLUMN IF EXISTS empresa_id;
ALTER TABLE solicitudes DROP COLUMN IF EXISTS empresa_nombre;
ALTER TABLE solicitudes DROP COLUMN IF EXISTS servidor_ip;
ALTER TABLE solicitudes DROP COLUMN IF EXISTS servidor_nombre;
ALTER TABLE solicitudes DROP COLUMN IF EXISTS servidor_puerto;
ALTER TABLE solicitudes DROP COLUMN IF EXISTS servidor_bd;
