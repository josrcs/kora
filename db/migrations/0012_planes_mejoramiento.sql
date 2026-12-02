-- =====================================================================
--  0012 · Planes de mejoramiento
--
--  Cuando un estudiante pierde una asignatura en un periodo, el docente le
--  asigna actividades de recuperación con fecha de entrega. El estudiante y
--  su acudiente las ven en el portal; el docente registra si las entregó y
--  si aprobó. La nota de recuperación sigue registrándose en la planilla
--  (grades.nota_recuperacion, con su tope y su ventana).
-- =====================================================================

BEGIN;

CREATE TYPE estado_plan AS ENUM ('ASIGNADO', 'ENTREGADO', 'APROBADO', 'NO_APROBADO');

CREATE TABLE improvement_plans (
  id                     uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id         uuid           NOT NULL,
  enrollment_id          uuid           NOT NULL,
  teacher_assignment_id  uuid           NOT NULL,
  period_id              uuid           NOT NULL,
  actividades            varchar(4000)  NOT NULL CHECK (length(trim(actividades)) >= 10),
  fecha_entrega          date           NOT NULL,
  estado                 estado_plan    NOT NULL DEFAULT 'ASIGNADO',
  observacion            varchar(1000),
  creado_por             uuid           NOT NULL,
  updated_by             uuid           NOT NULL,
  evaluado_at            timestamptz,
  created_at             timestamptz    NOT NULL DEFAULT now(),
  updated_at             timestamptz    NOT NULL DEFAULT now(),
  -- Un plan por estudiante, asignatura y periodo (se edita, no se duplica).
  CONSTRAINT improvement_plans_uq        UNIQUE (enrollment_id, teacher_assignment_id, period_id),
  CONSTRAINT improvement_plans_tenant_uq UNIQUE (institution_id, id),
  FOREIGN KEY (institution_id, enrollment_id)         REFERENCES enrollments (institution_id, id)         ON DELETE CASCADE,
  FOREIGN KEY (institution_id, teacher_assignment_id) REFERENCES teacher_assignments (institution_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (institution_id, period_id)             REFERENCES periods (institution_id, id)             ON DELETE RESTRICT,
  FOREIGN KEY (institution_id, creado_por)            REFERENCES users (institution_id, id),
  FOREIGN KEY (institution_id, updated_by)            REFERENCES users (institution_id, id)
);
CREATE INDEX improvement_plans_matricula_idx ON improvement_plans (enrollment_id, period_id);
CREATE INDEX improvement_plans_asignacion_idx ON improvement_plans (teacher_assignment_id, period_id);
CREATE TRIGGER trg_improvement_plans_touch BEFORE UPDATE ON improvement_plans
  FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();

-- Quien escribe es el docente de la asignación o coordinación; el estudiante
-- pertenece al grupo de la asignación y el periodo es del año de ese grupo.
CREATE FUNCTION fn_improvement_plans_validar() RETURNS trigger
  LANGUAGE plpgsql AS
$$
DECLARE v_grupo_asig uuid; v_grupo_mat uuid; v_anio_grupo uuid; v_anio_per uuid;
BEGIN
  PERFORM fn_assert_editor_asignacion(NEW.updated_by, NEW.teacher_assignment_id);
  IF TG_OP = 'INSERT' THEN
    PERFORM fn_assert_editor_asignacion(NEW.creado_por, NEW.teacher_assignment_id);
  ELSIF NEW.enrollment_id <> OLD.enrollment_id OR NEW.teacher_assignment_id <> OLD.teacher_assignment_id
        OR NEW.period_id <> OLD.period_id OR NEW.creado_por <> OLD.creado_por THEN
    RAISE EXCEPTION 'Un plan de mejoramiento no cambia de estudiante, asignatura, periodo ni autor'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT ta.group_id, g.academic_year_id INTO v_grupo_asig, v_anio_grupo
    FROM teacher_assignments ta JOIN groups g ON g.id = ta.group_id WHERE ta.id = NEW.teacher_assignment_id;
  SELECT group_id INTO v_grupo_mat FROM enrollments WHERE id = NEW.enrollment_id;
  SELECT academic_year_id INTO v_anio_per FROM periods WHERE id = NEW.period_id;
  IF v_grupo_mat IS DISTINCT FROM v_grupo_asig THEN
    RAISE EXCEPTION 'El estudiante no pertenece al grupo de esta asignatura' USING ERRCODE = 'check_violation';
  END IF;
  IF v_anio_per IS DISTINCT FROM v_anio_grupo THEN
    RAISE EXCEPTION 'El periodo no es del año lectivo del grupo' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.estado IN ('APROBADO', 'NO_APROBADO') THEN
    IF TG_OP = 'INSERT' OR OLD.estado NOT IN ('APROBADO', 'NO_APROBADO') OR NEW.estado <> OLD.estado THEN
      NEW.evaluado_at := now();
    END IF;
  ELSE
    NEW.evaluado_at := NULL;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER trg_improvement_plans_validar BEFORE INSERT OR UPDATE ON improvement_plans
  FOR EACH ROW EXECUTE FUNCTION fn_improvement_plans_validar();

CREATE TRIGGER trg_audit AFTER INSERT OR UPDATE OR DELETE ON improvement_plans FOR EACH ROW EXECUTE FUNCTION fn_audit();

ALTER TABLE improvement_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON improvement_plans
  USING (institution_id = app_institution_id())
  WITH CHECK (institution_id = app_institution_id());

COMMIT;

-- GRANT SELECT, INSERT, UPDATE, DELETE ON improvement_plans TO kora_app;
