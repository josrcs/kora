-- =====================================================================
--  0014 · Consola de operadores, plan por colegio y documentos editables
--
--  1. Plan contratado por cada colegio: módulos habilitados, tope de
--     estudiantes y vigencia. Lo configura el equipo de Kora desde la
--     CONSOLA (aplicación aparte), nunca el colegio.
--  2. Operadores de la consola (el equipo de Kora): cuentas propias, fuera
--     de los colegios, con doble factor obligatorio y bitácora inmutable.
--  3. Archivos del colegio (logo y hoja membreteada), guardados en la base.
--  4. Diseño del boletín (coordinación) y plantillas de certificados
--     (secretaría). Cada certificado expedido guarda una copia de la
--     plantilla con la que se generó: volver a descargarlo da el mismo texto.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
--  1. Plan del colegio
-- ---------------------------------------------------------------------
ALTER TABLE institutions
  ADD COLUMN plan             varchar(20)   NOT NULL DEFAULT 'COMPLETO'
                              CHECK (plan IN ('ESENCIAL', 'ESTANDAR', 'COMPLETO', 'PERSONALIZADO')),
  -- Los colegios existentes conservan todo lo que ya usaban.
  ADD COLUMN modulos          text[]        NOT NULL DEFAULT ARRAY[
                                'asistencia', 'convivencia', 'avisos', 'correo', 'corte', 'planes', 'comision',
                                'certificados', 'exportaciones', 'rectoria', 'sin_conexion', 'documentos'],
  ADD COLUMN max_estudiantes  integer       CHECK (max_estudiantes IS NULL OR max_estudiantes > 0),
  ADD COLUMN contrato_hasta   date,
  ADD COLUMN notas_internas   varchar(2000);

-- ---------------------------------------------------------------------
--  2. Operadores de la consola (equipo de Kora)
-- ---------------------------------------------------------------------
CREATE TYPE rol_operador AS ENUM ('DUENO', 'INGENIERO');

CREATE TABLE operators (
  id                     uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  email                  varchar(160)  NOT NULL CHECK (email = lower(email) AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  nombre                 varchar(120)  NOT NULL CHECK (length(trim(nombre)) >= 3),
  password_hash          text          NOT NULL,
  rol                    rol_operador  NOT NULL DEFAULT 'INGENIERO',
  activo                 boolean       NOT NULL DEFAULT true,
  debe_cambiar_password  boolean       NOT NULL DEFAULT true,
  -- Doble factor (TOTP, RFC 6238): obligatorio; se configura en el primer ingreso.
  totp_secreto           varchar(64),
  totp_activo            boolean       NOT NULL DEFAULT false,
  totp_ultimo_paso       bigint,
  sesion_version         integer       NOT NULL DEFAULT 1,
  ultimo_acceso_at       timestamptz,
  created_at             timestamptz   NOT NULL DEFAULT now(),
  updated_at             timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT operators_email_uq UNIQUE (email)
);
CREATE TRIGGER trg_operators_touch BEFORE UPDATE ON operators FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();

CREATE TABLE operator_login_attempts (
  id          bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email       varchar(160)  NOT NULL,
  ip          inet,
  exitoso     boolean       NOT NULL,
  created_at  timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX operator_login_attempts_idx ON operator_login_attempts (email, created_at DESC);

-- Bitácora de todo lo que hace un operador (crear colegios, cuentas, cambiar planes…). Inmutable.
CREATE TABLE operator_audit (
  id              bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  operator_id     uuid          REFERENCES operators (id) ON DELETE SET NULL,
  accion          varchar(60)   NOT NULL,
  institution_id  uuid          REFERENCES institutions (id) ON DELETE SET NULL,
  detalle         jsonb,
  ip              inet,
  created_at      timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX operator_audit_fecha_idx ON operator_audit (created_at DESC);

CREATE FUNCTION fn_operator_audit_inmutable() RETURNS trigger
  LANGUAGE plpgsql AS
$$
BEGIN
  -- Solo se permite el SET NULL en cascada al eliminar un operador o un colegio.
  IF TG_OP = 'UPDATE' AND NEW.accion = OLD.accion AND NEW.detalle IS NOT DISTINCT FROM OLD.detalle
     AND NEW.created_at = OLD.created_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'La bitácora de la consola no se modifica ni se borra' USING ERRCODE = 'check_violation';
END
$$;
CREATE TRIGGER trg_operator_audit_inmutable BEFORE UPDATE OR DELETE ON operator_audit
  FOR EACH ROW EXECUTE FUNCTION fn_operator_audit_inmutable();

-- ---------------------------------------------------------------------
--  3. Archivos del colegio
-- ---------------------------------------------------------------------
CREATE TYPE tipo_archivo AS ENUM ('LOGO', 'MEMBRETE');

CREATE TABLE institution_files (
  id              uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  uuid          NOT NULL REFERENCES institutions (id) ON DELETE CASCADE,
  tipo            tipo_archivo  NOT NULL,
  mime            varchar(20)   NOT NULL CHECK (mime IN ('image/png', 'image/jpeg')),
  nombre          varchar(200)  NOT NULL,
  tamano          integer       NOT NULL CHECK (tamano > 0 AND tamano <= 2097152),
  datos           bytea         NOT NULL,
  subido_por      uuid          NOT NULL,
  created_at      timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT institution_files_tipo_uq UNIQUE (institution_id, tipo),
  FOREIGN KEY (institution_id, subido_por) REFERENCES users (institution_id, id)
);

-- ---------------------------------------------------------------------
--  4a. Diseño del boletín (uno por colegio; lo edita coordinación)
-- ---------------------------------------------------------------------
CREATE TABLE document_settings (
  institution_id  uuid         NOT NULL REFERENCES institutions (id) ON DELETE CASCADE,
  tipo            varchar(20)  NOT NULL CHECK (tipo IN ('BOLETIN')),
  config          jsonb        NOT NULL,
  updated_by      uuid         NOT NULL,
  updated_at      timestamptz  NOT NULL DEFAULT now(),
  PRIMARY KEY (institution_id, tipo),
  FOREIGN KEY (institution_id, updated_by) REFERENCES users (institution_id, id)
);
CREATE TRIGGER trg_document_settings_touch BEFORE UPDATE ON document_settings FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();

-- ---------------------------------------------------------------------
--  4b. Plantillas de certificados (las crea la secretaría o coordinación)
-- ---------------------------------------------------------------------
CREATE TABLE certificate_templates (
  id                  uuid              PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id      uuid              NOT NULL,
  nombre              varchar(80)       NOT NULL CHECK (length(trim(nombre)) >= 3),
  -- CERTIFICADO_NOTAS agrega la tabla de valoraciones del año; CONSTANCIA, no.
  base                tipo_certificado  NOT NULL,
  -- Solo matrícula vigente del año activo (constancias) o cualquier año con periodos cerrados.
  solo_vigentes       boolean           NOT NULL DEFAULT false,
  contenido           jsonb             NOT NULL,
  activo              boolean           NOT NULL DEFAULT true,
  created_by          uuid              NOT NULL,
  updated_by          uuid              NOT NULL,
  created_at          timestamptz       NOT NULL DEFAULT now(),
  updated_at          timestamptz       NOT NULL DEFAULT now(),
  CONSTRAINT certificate_templates_nombre_uq UNIQUE (institution_id, nombre),
  CONSTRAINT certificate_templates_tenant_uq UNIQUE (institution_id, id),
  FOREIGN KEY (institution_id) REFERENCES institutions (id) ON DELETE CASCADE,
  FOREIGN KEY (institution_id, created_by) REFERENCES users (institution_id, id),
  FOREIGN KEY (institution_id, updated_by) REFERENCES users (institution_id, id)
);
CREATE TRIGGER trg_certificate_templates_touch BEFORE UPDATE ON certificate_templates FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();

-- Quién edita cada cosa (la app lo repite).
CREATE FUNCTION fn_documentos_autoria() RETURNS trigger
  LANGUAGE plpgsql AS
$$
BEGIN
  IF TG_TABLE_NAME = 'document_settings' THEN
    PERFORM fn_assert_rol(NEW.updated_by, ARRAY['COORDINATOR']::rol_usuario[], 'updated_by (diseño del boletín)');
  ELSIF TG_TABLE_NAME = 'certificate_templates' THEN
    PERFORM fn_assert_rol(NEW.updated_by, ARRAY['ADMIN', 'COORDINATOR']::rol_usuario[], 'updated_by (plantilla de certificado)');
  ELSE
    PERFORM fn_assert_rol(NEW.subido_por, ARRAY['ADMIN', 'COORDINATOR']::rol_usuario[], 'subido_por (archivo del colegio)');
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER trg_document_settings_autoria BEFORE INSERT OR UPDATE ON document_settings FOR EACH ROW EXECUTE FUNCTION fn_documentos_autoria();
CREATE TRIGGER trg_certificate_templates_autoria BEFORE INSERT OR UPDATE ON certificate_templates FOR EACH ROW EXECUTE FUNCTION fn_documentos_autoria();
CREATE TRIGGER trg_institution_files_autoria BEFORE INSERT OR UPDATE ON institution_files FOR EACH ROW EXECUTE FUNCTION fn_documentos_autoria();

CREATE TRIGGER trg_audit AFTER INSERT OR UPDATE OR DELETE ON certificate_templates FOR EACH ROW EXECUTE FUNCTION fn_audit();

-- Copia de la plantilla en cada certificado expedido (null = plantilla original de Kora).
-- Una plantilla ya usada no se puede borrar (RESTRICT): se desactiva.
ALTER TABLE issued_certificates
  ADD COLUMN plantilla_id  uuid,
  ADD COLUMN plantilla     jsonb,
  ADD FOREIGN KEY (institution_id, plantilla_id) REFERENCES certificate_templates (institution_id, id) ON DELETE RESTRICT;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['institution_files', 'document_settings', 'certificate_templates'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (institution_id = app_institution_id())
         WITH CHECK (institution_id = app_institution_id())', t);
  END LOOP;
END
$$;

COMMIT;

-- Permisos en producción:
--   La app de los colegios (kora_app) NO debe ver las tablas de operadores:
--     GRANT SELECT, INSERT, UPDATE, DELETE ON institution_files, document_settings, certificate_templates TO kora_app;
--   La consola usa su propio rol (kora_consola):
--     GRANT SELECT, INSERT, UPDATE ON operators, operator_login_attempts TO kora_consola;
--     GRANT SELECT, INSERT ON operator_audit TO kora_consola;
--     GRANT SELECT, INSERT, UPDATE ON institutions, users, performance_levels TO kora_consola;
--     GRANT SELECT ON enrollments, academic_years TO kora_consola;
