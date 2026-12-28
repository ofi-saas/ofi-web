import { supabase } from './supabase';
import type {
  WorkspaceDocument,
  WorkspaceFolder,
  WorkspaceTask,
  TaskPriority,
  CalendarEvent,
  CalendarEventColor,
  CRMContact,
  CRMConfig,
  OfiProject
} from '../store/useStore';
import { DEFAULT_WORKSPACE_SETTINGS, type WorkspaceSettings, type WorkspaceProfileType, type WorkspaceToolId } from './workspaceBlueprints';

export type WorkspaceSyncStatus = 'idle' | 'loading' | 'saving' | 'synced' | 'setup_required' | 'error';

interface FolderRow {
  user_id: string;
  id: string;
  project_id?: string;
  name: string;
  icon: string | null;
  parent_id: string | null;
  created_at: number;
  updated_at: number;
}

interface DocumentRow {
  user_id: string;
  id: string;
  project_id?: string;
  title: string;
  icon: string | null;
  cover_image: string | null;
  folder_id: string | null;
  is_favorite: boolean;
  is_archived: boolean;
  blocks: any;
  raw_text_preview: string;
  tags: any;
  created_at: number;
  updated_at: number;
  last_viewed_at: number;
}

interface TaskRow {
  user_id: string;
  id: string;
  project_id?: string;
  title: string;
  notes: string | null;
  completed: boolean;
  priority: string;
  due_date: string | null;
  folder_id: string | null;
  created_at: number;
  updated_at: number;
}

function isMissingColumnError(error: any): boolean {
  if (!error) return false;
  const code = error.code || '';
  const msg = (error.message || '').toLowerCase();
  return code === '42703' || code === 'PGRST204' || msg.includes('project_id');
}

async function upsertResilient(table: string, rows: Record<string, any> | Record<string, any>[], onConflict: string) {
  const first = await supabase.from(table).upsert(rows, { onConflict });
  if (first.error && isMissingColumnError(first.error)) {
    const stripProjectId = (r: Record<string, any>) => {
      const { project_id: _ignored, ...rest } = r;
      return rest;
    };
    const fallbackRows = Array.isArray(rows) ? rows.map(stripProjectId) : stripProjectId(rows);
    return await supabase.from(table).upsert(fallbackRows, { onConflict });
  }
  return first;
}

function isMissingTableError(error: any): boolean {
  if (!error) return false;
  const code = error.code || '';
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}

/**
 * Garantiza que tenemos una sesión autenticada válida y retorna el user_id del JWT activo.
 * Si el access_token está por expirar o vencido, intenta refrescar la sesión automáticamente.
 */
async function resolveAuthenticatedUserId(fallbackUserId: string): Promise<{
  userId: string | null;
  hasAccessToken: boolean;
}> {
  const { data: { session } } = await supabase.auth.getSession();

  if (session?.access_token && session?.user?.id) {
    const expiresAtMs = (session.expires_at || 0) * 1000;
    const isNearExpiry = expiresAtMs > 0 && expiresAtMs - Date.now() < 30_000;
    if (isNearExpiry) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      if (refreshed.session?.access_token && refreshed.session?.user?.id) {
        return { userId: refreshed.session.user.id, hasAccessToken: true };
      }
    }
    return { userId: session.user.id, hasAccessToken: true };
  }

  // Intentar refrescar si no hubo sesión inmediata
  const { data: refreshed } = await supabase.auth.refreshSession();
  if (refreshed.session?.access_token && refreshed.session?.user?.id) {
    return { userId: refreshed.session.user.id, hasAccessToken: true };
  }

  return { userId: fallbackUserId || null, hasAccessToken: false };
}

function toFolderRow(userId: string, folder: WorkspaceFolder): FolderRow {
  return {
    user_id: userId,
    id: folder.id,
    project_id: folder.projectId || 'default',
    name: folder.name,
    icon: folder.icon || '📁',
    parent_id: folder.parentId ?? null,
    created_at: folder.createdAt,
    updated_at: folder.updatedAt
  };
}

function fromFolderRow(row: FolderRow): WorkspaceFolder {
  return {
    id: row.id,
    projectId: row.project_id || 'default',
    name: row.name,
    icon: row.icon || '📁',
    parentId: row.parent_id ?? null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  };
}

function toDocumentRow(userId: string, doc: WorkspaceDocument): DocumentRow {
  return {
    user_id: userId,
    id: doc.id,
    project_id: doc.projectId || 'default',
    title: doc.title,
    icon: doc.icon ?? null,
    cover_image: doc.coverImage ?? null,
    folder_id: doc.folderId ?? null,
    is_favorite: !!doc.isFavorite,
    is_archived: !!doc.isArchived,
    blocks: doc.blocks || [],
    raw_text_preview: doc.rawTextPreview || '',
    tags: doc.tags || [],
    created_at: doc.createdAt,
    updated_at: doc.updatedAt,
    last_viewed_at: doc.lastViewedAt
  };
}

function fromDocumentRow(row: DocumentRow): WorkspaceDocument {
  return {
    id: row.id,
    projectId: row.project_id || 'default',
    title: row.title,
    icon: row.icon || undefined,
    coverImage: row.cover_image || undefined,
    folderId: row.folder_id ?? null,
    isFavorite: !!row.is_favorite,
    isArchived: !!row.is_archived,
    blocks: Array.isArray(row.blocks) ? row.blocks : [],
    rawTextPreview: row.raw_text_preview || '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    lastViewedAt: Number(row.last_viewed_at)
  };
}

function logRlsDiagnostic(action: string, error: any, userId: string, hasAccessToken: boolean) {
  console.error(`Error ${action} en Supabase:`, error);
  if (error?.code === '42501') {
    console.warn('[Workspace Sync RLS Diagnostic]', {
      sentUserId: userId,
      hasAccessToken,
      hint: hasAccessToken
        ? 'Hay token activo pero RLS rechazó la fila. Ejecuta todo supabase_workspace.sql en Supabase SQL Editor.'
        : 'No hay access_token válido en Supabase Auth. Cierra sesión y vuelve a iniciar sesión.'
    });
  }
}

export async function fetchWorkspaceFromSupabase(userId: string): Promise<{
  folders: WorkspaceFolder[];
  docs: WorkspaceDocument[];
  status: 'ok' | 'setup_required' | 'error';
  errorMessage?: string;
}> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) {
    return {
      folders: [],
      docs: [],
      status: 'error',
      errorMessage: 'Sesión de Supabase expirada. Vuelve a iniciar sesión.'
    };
  }

  const [foldersRes, docsRes] = await Promise.all([
    supabase
      .from('workspace_folders')
      .select('*')
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: true }),
    supabase
      .from('workspace_documents')
      .select('*')
      .eq('user_id', auth.userId)
      .order('updated_at', { ascending: false })
  ]);

  if (foldersRes.error || docsRes.error) {
    const err = foldersRes.error || docsRes.error;
    if (isMissingTableError(err)) {
      return {
        folders: [],
        docs: [],
        status: 'setup_required',
        errorMessage: 'Faltan las tablas del Workspace en Supabase (ejecuta supabase_workspace.sql).'
      };
    }
    logRlsDiagnostic('cargando Workspace', err, auth.userId, auth.hasAccessToken);
    return {
      folders: [],
      docs: [],
      status: 'error',
      errorMessage: err?.message || 'Error al cargar desde Supabase'
    };
  }

  return {
    folders: (foldersRes.data || []).map(fromFolderRow),
    docs: (docsRes.data || []).map(fromDocumentRow),
    status: 'ok'
  };
}

export async function upsertFolderInSupabase(userId: string, folder: WorkspaceFolder): Promise<{ ok: boolean; setupRequired?: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await upsertResilient('workspace_folders', toFolderRow(auth.userId, folder), 'user_id,id');

  if (error) {
    if (isMissingTableError(error)) return { ok: false, setupRequired: true };
    logRlsDiagnostic('guardando carpeta', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function upsertFoldersBatchInSupabase(userId: string, folders: WorkspaceFolder[]): Promise<{ ok: boolean; setupRequired?: boolean }> {
  if (folders.length === 0) return { ok: true };
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await upsertResilient('workspace_folders', folders.map(f => toFolderRow(auth.userId!, f)), 'user_id,id');

  if (error) {
    if (isMissingTableError(error)) return { ok: false, setupRequired: true };
    logRlsDiagnostic('guardando carpetas', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function deleteFolderInSupabase(userId: string, folderIds: string[]): Promise<{ ok: boolean; setupRequired?: boolean }> {
  if (folderIds.length === 0) return { ok: true };
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await supabase
    .from('workspace_folders')
    .delete()
    .eq('user_id', auth.userId)
    .in('id', folderIds);

  if (error) {
    if (isMissingTableError(error)) return { ok: false, setupRequired: true };
    logRlsDiagnostic('eliminando carpeta', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function upsertDocumentInSupabase(userId: string, doc: WorkspaceDocument): Promise<{ ok: boolean; setupRequired?: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await upsertResilient('workspace_documents', toDocumentRow(auth.userId, doc), 'user_id,id');

  if (error) {
    if (isMissingTableError(error)) return { ok: false, setupRequired: true };
    logRlsDiagnostic('guardando documento', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function upsertDocumentsBatchInSupabase(userId: string, docs: WorkspaceDocument[]): Promise<{ ok: boolean; setupRequired?: boolean }> {
  if (docs.length === 0) return { ok: true };
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await upsertResilient('workspace_documents', docs.map(d => toDocumentRow(auth.userId!, d)), 'user_id,id');

  if (error) {
    if (isMissingTableError(error)) return { ok: false, setupRequired: true };
    logRlsDiagnostic('guardando documentos', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function deleteDocumentInSupabase(userId: string, docId: string): Promise<{ ok: boolean; setupRequired?: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await supabase
    .from('workspace_documents')
    .delete()
    .eq('user_id', auth.userId)
    .eq('id', docId);

  if (error) {
    if (isMissingTableError(error)) return { ok: false, setupRequired: true };
    logRlsDiagnostic('eliminando documento', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

function toTaskRow(userId: string, task: WorkspaceTask): TaskRow {
  return {
    user_id: userId,
    id: task.id,
    project_id: task.projectId || 'default',
    title: task.title,
    notes: task.notes ?? null,
    completed: !!task.completed,
    priority: task.priority || 'medium',
    due_date: task.dueDate ?? null,
    folder_id: task.folderId ?? null,
    created_at: task.createdAt,
    updated_at: task.updatedAt
  };
}

function fromTaskRow(row: TaskRow): WorkspaceTask {
  const validPriority: TaskPriority =
    row.priority === 'high' || row.priority === 'low' ? row.priority : 'medium';
  return {
    id: row.id,
    projectId: row.project_id || 'default',
    title: row.title,
    notes: row.notes || undefined,
    completed: !!row.completed,
    priority: validPriority,
    dueDate: row.due_date ?? null,
    folderId: row.folder_id ?? null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  };
}

export async function fetchWorkspaceTasksFromSupabase(userId: string): Promise<{
  tasks: WorkspaceTask[];
  status: 'ok' | 'setup_required' | 'error';
}> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { tasks: [], status: 'error' };

  const { data, error } = await supabase
    .from('workspace_tasks')
    .select('*')
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingTableError(error)) return { tasks: [], status: 'setup_required' };
    logRlsDiagnostic('cargando tareas', error, auth.userId, auth.hasAccessToken);
    return { tasks: [], status: 'error' };
  }

  return {
    tasks: (data || []).map(fromTaskRow),
    status: 'ok'
  };
}

export async function upsertTaskInSupabase(userId: string, task: WorkspaceTask): Promise<{ ok: boolean; setupRequired?: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await upsertResilient('workspace_tasks', toTaskRow(auth.userId, task), 'user_id,id');

  if (error) {
    if (isMissingTableError(error)) return { ok: false, setupRequired: true };
    logRlsDiagnostic('guardando tarea', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function upsertTasksBatchInSupabase(userId: string, tasks: WorkspaceTask[]): Promise<{ ok: boolean; setupRequired?: boolean }> {
  if (tasks.length === 0) return { ok: true };
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await upsertResilient('workspace_tasks', tasks.map(t => toTaskRow(auth.userId!, t)), 'user_id,id');

  if (error) {
    if (isMissingTableError(error)) return { ok: false, setupRequired: true };
    logRlsDiagnostic('guardando tareas', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function deleteTasksInSupabase(userId: string, taskIds: string[]): Promise<{ ok: boolean; setupRequired?: boolean }> {
  if (taskIds.length === 0) return { ok: true };
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await supabase
    .from('workspace_tasks')
    .delete()
    .eq('user_id', auth.userId)
    .in('id', taskIds);

  if (error) {
    if (isMissingTableError(error)) return { ok: false, setupRequired: true };
    logRlsDiagnostic('eliminando tarea', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

// =============================================================================
// Calendar Events Sync
// =============================================================================

interface CalendarEventRow {
  user_id: string;
  id: string;
  project_id?: string;
  title: string;
  date: string;
  time: string | null;
  color: string;
  notes: string | null;
  contact_id: string | null;
  folder_id: string | null;
  created_at: number;
  updated_at: number;
}

function toCalendarEventRow(userId: string, event: CalendarEvent): CalendarEventRow {
  return {
    user_id: userId,
    id: event.id,
    project_id: event.projectId || 'default',
    title: event.title,
    date: event.date,
    time: event.time ?? null,
    color: event.color || 'indigo',
    notes: event.notes ?? null,
    contact_id: event.contactId ?? null,
    folder_id: event.folderId ?? null,
    created_at: event.createdAt,
    updated_at: event.updatedAt
  };
}

function fromCalendarEventRow(row: CalendarEventRow): CalendarEvent {
  const allowedColors: CalendarEventColor[] = ['indigo', 'emerald', 'amber', 'rose', 'sky'];
  const color: CalendarEventColor = allowedColors.includes(row.color as CalendarEventColor)
    ? (row.color as CalendarEventColor)
    : 'indigo';
  return {
    id: row.id,
    projectId: row.project_id || 'default',
    title: row.title,
    date: row.date,
    time: row.time || undefined,
    color,
    notes: row.notes || undefined,
    contactId: row.contact_id ?? null,
    folderId: row.folder_id ?? null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  };
}

export async function fetchCalendarEventsFromSupabase(userId: string): Promise<{
  events: CalendarEvent[];
  status: 'ok' | 'setup_required' | 'error';
}> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { events: [], status: 'error' };

  const { data, error } = await supabase
    .from('workspace_calendar_events')
    .select('*')
    .eq('user_id', auth.userId)
    .order('date', { ascending: true });

  if (error) {
    if (isMissingTableError(error)) return { events: [], status: 'setup_required' };
    logRlsDiagnostic('cargando eventos de calendario', error, auth.userId, auth.hasAccessToken);
    return { events: [], status: 'error' };
  }

  return { events: (data || []).map(fromCalendarEventRow), status: 'ok' };
}

export async function upsertCalendarEventInSupabase(userId: string, event: CalendarEvent): Promise<{ ok: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await upsertResilient('workspace_calendar_events', toCalendarEventRow(auth.userId, event), 'user_id,id');

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('guardando evento', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function upsertCalendarEventsBatchInSupabase(userId: string, events: CalendarEvent[]): Promise<{ ok: boolean }> {
  if (events.length === 0) return { ok: true };
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await upsertResilient('workspace_calendar_events', events.map(e => toCalendarEventRow(auth.userId!, e)), 'user_id,id');

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('guardando eventos', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function deleteCalendarEventInSupabase(userId: string, eventId: string): Promise<{ ok: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await supabase
    .from('workspace_calendar_events')
    .delete()
    .eq('user_id', auth.userId)
    .eq('id', eventId);

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('eliminando evento', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

// =============================================================================
// CRM Contacts & Config Sync
// =============================================================================

interface CRMContactRow {
  user_id: string;
  id: string;
  project_id?: string;
  name: string;
  company: string | null;
  phone: string | null;
  email: string | null;
  status: string;
  last_contact_date: string | null;
  next_follow_up_date: string | null;
  notes: string | null;
  custom_values: Record<string, string>;
  created_at: number;
  updated_at: number;
}

function toCRMContactRow(userId: string, contact: CRMContact): CRMContactRow {
  return {
    user_id: userId,
    id: contact.id,
    project_id: contact.projectId || 'default',
    name: contact.name,
    company: contact.company ?? null,
    phone: contact.phone ?? null,
    email: contact.email ?? null,
    status: contact.status || 'Lead',
    last_contact_date: contact.lastContactDate ?? null,
    next_follow_up_date: contact.nextFollowUpDate ?? null,
    notes: contact.notes ?? null,
    custom_values: contact.customValues || {},
    created_at: contact.createdAt,
    updated_at: contact.updatedAt
  };
}

function fromCRMContactRow(row: CRMContactRow): CRMContact {
  return {
    id: row.id,
    projectId: row.project_id || 'default',
    name: row.name,
    company: row.company || undefined,
    phone: row.phone || undefined,
    email: row.email || undefined,
    status: row.status || 'Lead',
    lastContactDate: row.last_contact_date ?? null,
    nextFollowUpDate: row.next_follow_up_date ?? null,
    notes: row.notes || undefined,
    customValues: row.custom_values && typeof row.custom_values === 'object' ? row.custom_values : {},
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  };
}

export async function fetchCRMFromSupabase(userId: string): Promise<{
  contacts: CRMContact[];
  config: CRMConfig | null;
  status: 'ok' | 'setup_required' | 'error';
}> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { contacts: [], config: null, status: 'error' };

  const [contactsRes, configRes] = await Promise.all([
    supabase
      .from('workspace_crm_contacts')
      .select('*')
      .eq('user_id', auth.userId)
      .order('updated_at', { ascending: false }),
    supabase
      .from('workspace_crm_config')
      .select('*')
      .eq('user_id', auth.userId)
      .maybeSingle()
  ]);

  if (contactsRes.error || configRes.error) {
    const err = contactsRes.error || configRes.error;
    if (isMissingTableError(err)) return { contacts: [], config: null, status: 'setup_required' };
    logRlsDiagnostic('cargando CRM', err, auth.userId, auth.hasAccessToken);
    return { contacts: [], config: null, status: 'error' };
  }

  const config: CRMConfig | null = configRes.data
    ? {
        statuses: Array.isArray(configRes.data.statuses) ? configRes.data.statuses : [],
        customFields: Array.isArray(configRes.data.custom_fields) ? configRes.data.custom_fields : []
      }
    : null;

  return {
    contacts: (contactsRes.data || []).map(fromCRMContactRow),
    config,
    status: 'ok'
  };
}

export async function upsertCRMContactInSupabase(userId: string, contact: CRMContact): Promise<{ ok: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await upsertResilient('workspace_crm_contacts', toCRMContactRow(auth.userId, contact), 'user_id,id');

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('guardando contacto CRM', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function upsertCRMContactsBatchInSupabase(userId: string, contacts: CRMContact[]): Promise<{ ok: boolean }> {
  if (contacts.length === 0) return { ok: true };
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await upsertResilient('workspace_crm_contacts', contacts.map(c => toCRMContactRow(auth.userId!, c)), 'user_id,id');

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('guardando contactos CRM', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function deleteCRMContactInSupabase(userId: string, contactId: string): Promise<{ ok: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await supabase
    .from('workspace_crm_contacts')
    .delete()
    .eq('user_id', auth.userId)
    .eq('id', contactId);

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('eliminando contacto CRM', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function upsertCRMConfigInSupabase(userId: string, config: CRMConfig): Promise<{ ok: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await supabase
    .from('workspace_crm_config')
    .upsert(
      {
        user_id: auth.userId,
        statuses: config.statuses,
        custom_fields: config.customFields,
        updated_at: Date.now()
      },
      { onConflict: 'user_id' }
    );

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('guardando configuración CRM', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

// =============================================================================
// Workspace Settings Sync (Blueprint / Enabled Tools)
// =============================================================================

export async function fetchWorkspaceSettingsFromSupabase(userId: string): Promise<{
  settings: WorkspaceSettings | null;
  status: 'ok' | 'setup_required' | 'error';
}> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { settings: null, status: 'error' };

  const { data, error } = await supabase
    .from('workspace_settings')
    .select('*')
    .eq('user_id', auth.userId)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) return { settings: null, status: 'setup_required' };
    logRlsDiagnostic('cargando configuración de oficina', error, auth.userId, auth.hasAccessToken);
    return { settings: null, status: 'error' };
  }

  if (!data) return { settings: null, status: 'ok' };

  return {
    settings: {
      profileType: (data.profile_type || 'business') as WorkspaceProfileType,
      profileLabel: data.profile_label || 'Oficina Virtual',
      enabledTools: Array.isArray(data.enabled_tools) ? (data.enabled_tools as WorkspaceToolId[]) : ['today', 'tasks', 'calendar', 'crm'],
      showOperationMode: data.show_operation_mode !== false,
      crmEntityLabel: data.crm_entity_label || 'Contactos'
    },
    status: 'ok'
  };
}

export async function upsertWorkspaceSettingsInSupabase(userId: string, settings: WorkspaceSettings): Promise<{ ok: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await supabase
    .from('workspace_settings')
    .upsert(
      {
        user_id: auth.userId,
        profile_type: settings.profileType,
        profile_label: settings.profileLabel,
        enabled_tools: settings.enabledTools,
        show_operation_mode: settings.showOperationMode,
        crm_entity_label: settings.crmEntityLabel,
        updated_at: Date.now()
      },
      { onConflict: 'user_id' }
    );

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('guardando configuración de oficina', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

// =============================================================================
// Projects / Offices Sync (Multi-project / Holding)
// =============================================================================

export async function fetchProjectsFromSupabase(userId: string): Promise<{
  projects: OfiProject[];
  status: 'ok' | 'setup_required' | 'error';
}> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { projects: [], status: 'error' };

  const { data, error } = await supabase
    .from('workspace_projects')
    .select('*')
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: true });

  if (error) {
    if (isMissingTableError(error)) return { projects: [], status: 'setup_required' };
    logRlsDiagnostic('cargando proyectos', error, auth.userId, auth.hasAccessToken);
    return { projects: [], status: 'error' };
  }

  const projects: OfiProject[] = (data || []).map((row: any) => ({
    id: row.id,
    name: row.name,
    icon: row.icon || '🏢',
    settings: { ...DEFAULT_WORKSPACE_SETTINGS, ...(row.settings || {}) },
    crmConfig: row.crm_config && Array.isArray(row.crm_config.statuses)
      ? row.crm_config
      : { statuses: ['Lead', 'Contactado', 'En negociación', 'Cliente activo', 'Pausado'], customFields: [] },
    sectors: Array.isArray(row.sectors) ? row.sectors : ['Estrategia', 'Marketing', 'Ventas', 'Operaciones', 'Finanzas'],
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }));

  return { projects, status: 'ok' };
}

export async function upsertProjectInSupabase(userId: string, project: OfiProject): Promise<{ ok: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await supabase
    .from('workspace_projects')
    .upsert(
      {
        user_id: auth.userId,
        id: project.id,
        name: project.name,
        icon: project.icon || '🏢',
        settings: project.settings,
        crm_config: project.crmConfig,
        sectors: project.sectors,
        created_at: project.createdAt,
        updated_at: project.updatedAt
      },
      { onConflict: 'user_id,id' }
    );

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('guardando proyecto', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function upsertProjectsBatchInSupabase(userId: string, projects: OfiProject[]): Promise<{ ok: boolean }> {
  if (projects.length === 0) return { ok: true };
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await supabase
    .from('workspace_projects')
    .upsert(
      projects.map(p => ({
        user_id: auth.userId,
        id: p.id,
        name: p.name,
        icon: p.icon || '🏢',
        settings: p.settings,
        crm_config: p.crmConfig,
        sectors: p.sectors,
        created_at: p.createdAt,
        updated_at: p.updatedAt
      })),
      { onConflict: 'user_id,id' }
    );

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('guardando proyectos', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}

export async function deleteProjectInSupabase(userId: string, projectId: string): Promise<{ ok: boolean }> {
  const auth = await resolveAuthenticatedUserId(userId);
  if (!auth.userId || !auth.hasAccessToken) return { ok: false };

  const { error } = await supabase
    .from('workspace_projects')
    .delete()
    .eq('user_id', auth.userId)
    .eq('id', projectId);

  if (error) {
    if (!isMissingTableError(error)) logRlsDiagnostic('eliminando proyecto', error, auth.userId, auth.hasAccessToken);
    return { ok: false };
  }
  return { ok: true };
}
