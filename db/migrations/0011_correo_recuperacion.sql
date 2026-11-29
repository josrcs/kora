-- =====================================================================
--  0011 · Correo saliente y recuperación de contraseña
--
--  email_outbox: bandeja de salida. Todo correo se guarda primero aquí y luego
--    se envía por SMTP (si está configurado). Así ningún correo se pierde si el
--    servidor de correo falla, y queda constancia de qué se envió y cuándo.
--  password_resets: enlaces de un solo uso para restablecer la contraseña. Solo
--    se guarda el HASH del token (si alguien leyera la tabla, no podría usarlo).
--  users.notificaciones_correo: el usuario puede dejar de recibir avisos
--    automáticos (los correos de seguridad, como restablecer la clave, siempre se envían).
-- =====================================================================

BEGIN;

ALTER TABLE users ADD COLUMN notificaciones_correo boolean NOT NULL DEFAULT true;

CREATE TYPE estado_correo AS ENUM ('PENDIENTE', 'ENVIADO', 'ERROR', 'SIN_SMTP');

CREATE TABLE email_outbox (
  id              uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  uuid           NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  user_id         uuid,
  para            varchar(160)   NOT NULL,
  asunto          varchar(200)   NOT NULL,
  texto           text           NOT NULL,
  tipo            varchar(40)    NOT NULL,
  estado          estado_correo  NOT NULL DEFAULT 'PENDIENTE',
  intentos        smallint       NOT NULL DEFAULT 0,
  error           varchar(500),
  created_at      timestamptz    NOT NULL DEFAULT now(),
  enviado_at      timestamptz,
  FOREIGN KEY (institution_id, user_id) REFERENCES users (institution_id, id) ON DELETE CASCADE
);
CREATE INDEX email_outbox_pendientes_idx ON email_outbox (created_at) WHERE estado = 'PENDIENTE';
CREATE INDEX email_outbox_colegio_idx ON email_outbox (institution_id, created_at DESC);

CREATE TABLE password_resets (
  id              uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  uuid         NOT NULL,
  user_id         uuid         NOT NULL,
  token_hash      char(64)     NOT NULL UNIQUE,
  expira_at       timestamptz  NOT NULL,
  usado_at        timestamptz,
  ip              inet,
  created_at      timestamptz  NOT NULL DEFAULT now(),
  FOREIGN KEY (institution_id, user_id) REFERENCES users (institution_id, id) ON DELETE CASCADE
);
CREATE INDEX password_resets_usuario_idx ON password_resets (user_id, created_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['email_outbox', 'password_resets'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (institution_id = app_institution_id())
         WITH CHECK (institution_id = app_institution_id())', t);
  END LOOP;
END
$$;

COMMIT;

-- GRANT SELECT, INSERT, UPDATE, DELETE ON email_outbox, password_resets TO kora_app;
