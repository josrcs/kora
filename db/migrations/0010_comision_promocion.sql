-- =====================================================================
--  0010 · Comisión de evaluación y promoción (Decreto 1290 de 2009, art. 11)
--
--  Al final del año la comisión de cada grado analiza el resultado de cada
--  estudiante y decide su promoción. Kora calcula el acumulado anual, sugiere
--  la decisión según el SIEE del colegio y guarda la decisión y el acta.
--
--  institutions.max_asignaturas_perdidas: cuántas asignaturas puede perder un
--  estudiante y aun así ser promovido (con plan de apoyo). Con más, no se promueve.
-- =====================================================================

BEGIN;

ALTER TABLE institutions
  ADD COLUMN max_asignaturas_perdidas smallint NOT NULL DEFAULT 2 CHECK (max_asignaturas_perdidas BETWEEN 0 AND 10);

CREATE TYPE decision_promocion AS ENUM ('PROMOVIDO', 'PROMOVIDO_CON_PLAN', 'NO_PROMOVIDO');

-- Acta de la comisión: una por grado y año.
CREATE TABLE promotion_acts (
  id                uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id    uuid          NOT NULL,
  academic_year_id  uuid          NOT NULL,
  grade_level_id    uuid          NOT NULL,
  fecha             date          NOT NULL,
  integrantes       varchar(2000) NOT NULL CHECK (length(trim(integrantes)) >= 5),
  observaciones     varchar(4000),
  registrada_por    uuid          NOT NULL,
  created_at        timestamptz   NOT NULL DEFAULT now(),
  updated_at        timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT promotion_acts_grado_uq  UNIQUE (academic_year_id, grade_level_id),
  CONSTRAINT promotion_acts_tenant_uq UNIQUE (institution_id, id),
  FOREIGN KEY (institution_id, academic_year_id) REFERENCES academic_years (institution_id, id) ON DELETE CASCADE,
  FOREIGN KEY (institution_id, grade_level_id)   REFERENCES grade_levels (institution_id, id)   ON DELETE RESTRICT,
  FOREIGN KEY (institution_id, registrada_por)   REFERENCES users (institution_id, id)
);
CREATE TRIGGER trg_promotion_acts_touch BEFORE UPDATE ON promotion_acts FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();

-- Decisión por estudiante (matrícula del año).
CREATE TABLE promotion_decisions (
  id              uuid                PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  uuid                NOT NULL,
  enrollment_id   uuid                NOT NULL,
  decision        decision_promocion  NOT NULL,
  promedio        numeric(3,2),
  perdidas        smallint            NOT NULL DEFAULT 0,
  observacion     varchar(1000),
  decidida_por    uuid                NOT NULL,
  created_at      timestamptz         NOT NULL DEFAULT now(),
  updated_at      timestamptz         NOT NULL DEFAULT now(),
  CONSTRAINT promotion_decisions_matricula_uq UNIQUE (enrollment_id),
  CONSTRAINT promotion_decisions_tenant_uq    UNIQUE (institution_id, id),
  FOREIGN KEY (institution_id, enrollment_id) REFERENCES enrollments (institution_id, id) ON DELETE CASCADE,
  FOREIGN KEY (institution_id, decidida_por)  REFERENCES users (institution_id, id)
);
CREATE TRIGGER trg_promotion_decisions_touch BEFORE UPDATE ON promotion_decisions FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();

-- Solo coordinación registra actas y decisiones.
CREATE FUNCTION fn_comision_autoria() RETURNS trigger
  LANGUAGE plpgsql AS
$$
BEGIN
  IF TG_TABLE_NAME = 'promotion_acts' THEN
    PERFORM fn_assert_rol(NEW.registrada_por, ARRAY['COORDINATOR']::rol_usuario[], 'registrada_por (acta de comisión)');
  ELSE
    PERFORM fn_assert_rol(NEW.decidida_por, ARRAY['COORDINATOR']::rol_usuario[], 'decidida_por (decisión de promoción)');
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER trg_promotion_acts_autoria BEFORE INSERT OR UPDATE ON promotion_acts FOR EACH ROW EXECUTE FUNCTION fn_comision_autoria();
CREATE TRIGGER trg_promotion_decisions_autoria BEFORE INSERT OR UPDATE ON promotion_decisions FOR EACH ROW EXECUTE FUNCTION fn_comision_autoria();

CREATE TRIGGER trg_audit AFTER INSERT OR UPDATE OR DELETE ON promotion_acts      FOR EACH ROW EXECUTE FUNCTION fn_audit();
CREATE TRIGGER trg_audit AFTER INSERT OR UPDATE OR DELETE ON promotion_decisions FOR EACH ROW EXECUTE FUNCTION fn_audit();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['promotion_acts', 'promotion_decisions'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (institution_id = app_institution_id())
         WITH CHECK (institution_id = app_institution_id())', t);
  END LOOP;
END
$$;

COMMIT;

-- GRANT SELECT, INSERT, UPDATE, DELETE ON promotion_acts, promotion_decisions TO kora_app;
