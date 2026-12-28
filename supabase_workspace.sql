-- =============================================================================
-- BUSY Workspace: Tablas de Carpetas y Documentos en Supabase
-- Ejecuta TODO este script en el SQL Editor de tu proyecto de Supabase.
-- =============================================================================

-- 1. Tabla de Carpetas del Workspace
CREATE TABLE IF NOT EXISTS public.workspace_folders (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  project_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  icon TEXT DEFAULT '📁',
  parent_id TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, id)
);
ALTER TABLE public.workspace_folders ADD COLUMN IF NOT EXISTS project_id TEXT NOT NULL DEFAULT 'default';

-- 2. Tabla de Documentos del Workspace
CREATE TABLE IF NOT EXISTS public.workspace_documents (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  project_id TEXT NOT NULL DEFAULT 'default',
  title TEXT NOT NULL DEFAULT 'Sin título',
  icon TEXT DEFAULT '📄',
  cover_image TEXT,
  folder_id TEXT,
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
  raw_text_preview TEXT NOT NULL DEFAULT '',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  last_viewed_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, id)
);
ALTER TABLE public.workspace_documents ADD COLUMN IF NOT EXISTS project_id TEXT NOT NULL DEFAULT 'default';

-- 3. Tabla de Tareas del Workspace
CREATE TABLE IF NOT EXISTS public.workspace_tasks (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  project_id TEXT NOT NULL DEFAULT 'default',
  title TEXT NOT NULL,
  notes TEXT,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  priority TEXT NOT NULL DEFAULT 'medium',
  due_date TEXT,
  folder_id TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, id)
);
ALTER TABLE public.workspace_tasks ADD COLUMN IF NOT EXISTS project_id TEXT NOT NULL DEFAULT 'default';

-- 4. Tabla de Eventos de Calendario
CREATE TABLE IF NOT EXISTS public.workspace_calendar_events (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  project_id TEXT NOT NULL DEFAULT 'default',
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT,
  color TEXT NOT NULL DEFAULT 'indigo',
  notes TEXT,
  contact_id TEXT,
  folder_id TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, id)
);
ALTER TABLE public.workspace_calendar_events ADD COLUMN IF NOT EXISTS project_id TEXT NOT NULL DEFAULT 'default';

-- 5. Tabla de Contactos del CRM
CREATE TABLE IF NOT EXISTS public.workspace_crm_contacts (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  project_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  company TEXT,
  phone TEXT,
  email TEXT,
  status TEXT NOT NULL DEFAULT 'Lead',
  last_contact_date TEXT,
  next_follow_up_date TEXT,
  notes TEXT,
  custom_values JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, id)
);
ALTER TABLE public.workspace_crm_contacts ADD COLUMN IF NOT EXISTS project_id TEXT NOT NULL DEFAULT 'default';

-- 5b. Tabla de Proyectos / Oficinas (Holding / Multiproyecto)
CREATE TABLE IF NOT EXISTS public.workspace_projects (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '🏢',
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  crm_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  sectors JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, id)
);

-- 6. Configuración del CRM (estados y campos personalizados por usuario)
CREATE TABLE IF NOT EXISTS public.workspace_crm_config (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  statuses JSONB NOT NULL DEFAULT '["Lead","Contactado","En negociación","Cliente activo","Pausado"]'::jsonb,
  custom_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at BIGINT NOT NULL
);

-- 7. Configuración de la Oficina Virtual (perfil, herramientas habilitadas, etiquetas)
CREATE TABLE IF NOT EXISTS public.workspace_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_type TEXT NOT NULL DEFAULT 'business',
  profile_label TEXT NOT NULL DEFAULT 'Oficina Virtual',
  enabled_tools JSONB NOT NULL DEFAULT '["today","tasks","calendar","crm"]'::jsonb,
  show_operation_mode BOOLEAN NOT NULL DEFAULT TRUE,
  crm_entity_label TEXT NOT NULL DEFAULT 'Contactos',
  updated_at BIGINT NOT NULL
);

-- 8. Permisos explícitos para usuarios autenticados
GRANT ALL ON TABLE public.workspace_folders TO authenticated;
GRANT ALL ON TABLE public.workspace_documents TO authenticated;
GRANT ALL ON TABLE public.workspace_tasks TO authenticated;
GRANT ALL ON TABLE public.workspace_calendar_events TO authenticated;
GRANT ALL ON TABLE public.workspace_crm_contacts TO authenticated;
GRANT ALL ON TABLE public.workspace_crm_config TO authenticated;
GRANT ALL ON TABLE public.workspace_settings TO authenticated;
GRANT ALL ON TABLE public.workspace_projects TO authenticated;

-- 9. Habilitar Row Level Security (RLS)
ALTER TABLE public.workspace_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_crm_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_crm_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_projects ENABLE ROW LEVEL SECURITY;

-- 9. Políticas RLS unificadas por tabla
DROP POLICY IF EXISTS "Users can select own workspace folders" ON public.workspace_folders;
DROP POLICY IF EXISTS "Users can insert own workspace folders" ON public.workspace_folders;
DROP POLICY IF EXISTS "Users can update own workspace folders" ON public.workspace_folders;
DROP POLICY IF EXISTS "Users can delete own workspace folders" ON public.workspace_folders;
DROP POLICY IF EXISTS "Users manage own workspace folders" ON public.workspace_folders;

CREATE POLICY "Users manage own workspace folders"
  ON public.workspace_folders
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can select own workspace documents" ON public.workspace_documents;
DROP POLICY IF EXISTS "Users can insert own workspace documents" ON public.workspace_documents;
DROP POLICY IF EXISTS "Users can update own workspace documents" ON public.workspace_documents;
DROP POLICY IF EXISTS "Users can delete own workspace documents" ON public.workspace_documents;
DROP POLICY IF EXISTS "Users manage own workspace documents" ON public.workspace_documents;

CREATE POLICY "Users manage own workspace documents"
  ON public.workspace_documents
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own workspace tasks" ON public.workspace_tasks;

CREATE POLICY "Users manage own workspace tasks"
  ON public.workspace_tasks
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own workspace calendar events" ON public.workspace_calendar_events;

CREATE POLICY "Users manage own workspace calendar events"
  ON public.workspace_calendar_events
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own workspace crm contacts" ON public.workspace_crm_contacts;

CREATE POLICY "Users manage own workspace crm contacts"
  ON public.workspace_crm_contacts
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own workspace crm config" ON public.workspace_crm_config;

CREATE POLICY "Users manage own workspace crm config"
  ON public.workspace_crm_config
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own workspace settings" ON public.workspace_settings;

CREATE POLICY "Users manage own workspace settings"
  ON public.workspace_settings
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own workspace projects" ON public.workspace_projects;

CREATE POLICY "Users manage own workspace projects"
  ON public.workspace_projects
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 11. Verificación: al ejecutar, deberías ver 8 filas listadas abajo
SELECT tablename, policyname, roles, cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'workspace_folders',
    'workspace_documents',
    'workspace_tasks',
    'workspace_calendar_events',
    'workspace_crm_contacts',
    'workspace_crm_config',
    'workspace_settings',
    'workspace_projects'
  );
