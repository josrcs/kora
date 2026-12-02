-- =====================================================================
--  0013 · Certificados y constancias de estudio
--
--  La secretaría expide en PDF la constancia de estudio (matrícula vigente)
--  y el certificado de estudios (valoraciones del año). Cada documento queda
--  registrado con un consecutivo por colegio y año, y un código para que
--  quien lo reciba (otro colegio, una empresa, una EPS) verifique que es
--  auténtico en /verificar/<código>, sin iniciar sesión.
--
--  El registro es inmutable: un documento expedido no se edita ni se borra.
-- =====================================================================

BEGIN;

CREATE TYPE tipo_certificado AS ENUM ('CONSTANCIA', 'CERTIFICADO_NOTAS');

CREATE TABLE issued_certificates (
  id              uuid              PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  uuid              NOT NULL,
  tipo            tipo_certificado  NOT NULL,
  enrollment_id   uuid              NOT NULL,
  anio_emision    smallint          NOT NULL,
  consecutivo     integer           NOT NULL CHECK (consecutivo > 0),
  -- 10 caracteres sin ambigüedades (sin 0/O ni 1/I/L): fácil de dictar y difícil de adivinar.
  codigo          char(10)          NOT NULL UNIQUE CHECK (codigo ~ '^[2-9A-HJKMNP-Z]{10}$'),
  destino         varchar(120)      NOT NULL DEFAULT 'A quien interese',
  emitido_por     uuid              NOT NULL,
  created_at      timestamptz       NOT NULL DEFAULT now(),
  CONSTRAINT issued_certificates_consecutivo_uq UNIQUE (institution_id, anio_emision, consecutivo),
  CONSTRAINT issued_certificates_tenant_uq      UNIQUE (institution_id, id),
  FOREIGN KEY (institution_id, enrollment_id) REFERENCES enrollments (institution_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institution_id, emitido_por)   REFERENCES users (institution_id, id)
);
CREATE INDEX issued_certificates_recientes_idx ON issued_certificates (institution_id, created_at DESC);

CREATE FUNCTION fn_issued_certificates_validar() RETURNS trigger
  LANGUAGE plpgsql AS
$$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Un certificado expedido no se modifica ni se elimina; expida uno nuevo'
      USING ERRCODE = 'check_violation';
  END IF;
  PERFORM fn_assert_rol(NEW.emitido_por, ARRAY['ADMIN', 'COORDINATOR', 'RECTOR']::rol_usuario[], 'emitido_por (certificado)');
  RETURN NEW;
END
$$;
CREATE TRIGGER trg_issued_certificates_validar BEFORE INSERT OR UPDATE OR DELETE ON issued_certificates
  FOR EACH ROW EXECUTE FUNCTION fn_issued_certificates_validar();

ALTER TABLE issued_certificates ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON issued_certificates
  USING (institution_id = app_institution_id())
  WITH CHECK (institution_id = app_institution_id());

-- Verificación pública: devuelve SOLO lo necesario para confirmar el documento
-- (nunca notas), con el documento de identidad enmascarado. SECURITY DEFINER
-- porque quien verifica no tiene sesión ni colegio; el código es el secreto.
CREATE FUNCTION fn_verificar_certificado(p_codigo text)
  RETURNS TABLE (colegio text, codigo_dane text, municipio text, tipo tipo_certificado, consecutivo text,
                 estudiante text, documento text, grado text, anio smallint, expedido timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path FROM CURRENT AS
$$
  SELECT i.nombre::text, i.codigo_dane::text, i.municipio::text, c.tipo,
         c.anio_emision || '-' || lpad(c.consecutivo::text, 4, '0'),
         (u.nombres || ' ' || u.apellidos)::text,
         repeat('•', greatest(length(u.documento_identidad) - 4, 0)) || right(u.documento_identidad, 4),
         gl.nombre::text, ay.anio, c.created_at
    FROM issued_certificates c
    JOIN institutions i   ON i.id = c.institution_id
    JOIN enrollments e    ON e.id = c.enrollment_id
    JOIN users u          ON u.id = e.student_id
    JOIN groups g         ON g.id = e.group_id
    JOIN grade_levels gl  ON gl.id = g.grade_level_id
    JOIN academic_years ay ON ay.id = e.academic_year_id
   WHERE c.codigo = upper(trim(p_codigo))
$$;

COMMIT;

-- GRANT SELECT, INSERT ON issued_certificates TO kora_app;
-- GRANT EXECUTE ON FUNCTION fn_verificar_certificado(text) TO kora_app;
