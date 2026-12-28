import { create } from 'zustand';
import {
  fetchWorkspaceFromSupabase,
  upsertFolderInSupabase,
  upsertFoldersBatchInSupabase,
  deleteFolderInSupabase,
  upsertDocumentInSupabase,
  upsertDocumentsBatchInSupabase,
  deleteDocumentInSupabase,
  fetchWorkspaceTasksFromSupabase,
  upsertTaskInSupabase,
  upsertTasksBatchInSupabase,
  deleteTasksInSupabase,
  fetchCalendarEventsFromSupabase,
  upsertCalendarEventInSupabase,
  upsertCalendarEventsBatchInSupabase,
  deleteCalendarEventInSupabase,
  fetchCRMFromSupabase,
  upsertCRMContactInSupabase,
  upsertCRMContactsBatchInSupabase,
  deleteCRMContactInSupabase,
  upsertCRMConfigInSupabase,
  fetchWorkspaceSettingsFromSupabase,
  upsertWorkspaceSettingsInSupabase,
  fetchProjectsFromSupabase,
  upsertProjectInSupabase,
  upsertProjectsBatchInSupabase,
  deleteProjectInSupabase,
  type WorkspaceSyncStatus
} from '../lib/workspaceSync';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  type WorkspaceBlueprint,
  type WorkspaceSettings
} from '../lib/workspaceBlueprints';
import { WORKSPACE_TEMPLATES } from '../components/workspace/templates';

function safeSetItem(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn(`No se pudo escribir en localStorage (${key}):`, err);
  }
}

function safeRemoveItem(key: string) {
  try {
    localStorage.removeItem(key);
  } catch (err) {
    console.warn(`No se pudo eliminar de localStorage (${key}):`, err);
  }
}

const pendingDocSyncTimers: Record<string, ReturnType<typeof setTimeout>> = {};

export interface BusinessContext {
  website?: string;
  whatWeDo: string;
  whatWeSell: string;
  targetCustomers: string;
  revenueModel: string;
  currentSituation: string;
  mainProblems: string;
  goals: string;
  brandManual?: string;
}

export interface PendingTask {
  id: string;
  projectId?: string;
  source: string; // 'Asistente', 'Marketing', 'Finanzas', etc.
  title: string;
  rationale: string;
  actionable: string;
  imagePrompt?: string;
  emailDraft?: { to: string, subject: string, body: string };
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatThread {
  id: string;
  projectId?: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
}

export interface SectorMemory {
  kpis: { id: string; name: string; value: string }[];
  campaigns: { id: string; name: string; status: string }[];
  notes: string;
  dataSources: { id: string; url: string; content: string }[];
  customData?: any;
}

export type BlockType = 
  | 'paragraph' 
  | 'heading_1' 
  | 'heading_2' 
  | 'heading_3' 
  | 'bullet_list' 
  | 'numbered_list' 
  | 'todo' 
  | 'callout' 
  | 'quote' 
  | 'divider' 
  | 'image' 
  | 'file' 
  | 'code';

export interface DocBlock {
  id: string;
  type: BlockType;
  content: string;
  checked?: boolean;
  properties?: {
    icon?: string;
    language?: string;
    caption?: string;
    fileSize?: string;
    fileName?: string;
  };
}

export interface WorkspaceFolder {
  id: string;
  projectId?: string;
  name: string;
  icon?: string;
  parentId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceDocument {
  id: string;
  projectId?: string;
  title: string;
  icon?: string;
  coverImage?: string;
  folderId?: string | null;
  isFavorite: boolean;
  isArchived: boolean;
  blocks: DocBlock[];
  rawTextPreview: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  lastViewedAt: number;
}

export type TaskPriority = 'low' | 'medium' | 'high';

export interface WorkspaceTask {
  id: string;
  projectId?: string;
  title: string;
  notes?: string;
  completed: boolean;
  priority: TaskPriority;
  dueDate?: string | null;
  folderId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export type WorkspaceSection = 'today' | 'documents' | 'tasks' | 'calendar' | 'crm';

export type CalendarEventColor = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky';

export interface CalendarEvent {
  id: string;
  projectId?: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm optional
  color: CalendarEventColor;
  notes?: string;
  contactId?: string | null;
  folderId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export type CRMFieldType = 'text' | 'number' | 'date' | 'url';

export interface CRMFieldDefinition {
  id: string;
  label: string;
  type: CRMFieldType;
  showInTable: boolean;
}

export interface CRMConfig {
  statuses: string[];
  customFields: CRMFieldDefinition[];
}

export interface CRMContact {
  id: string;
  projectId?: string;
  name: string;
  company?: string;
  phone?: string;
  email?: string;
  status: string;
  lastContactDate?: string | null; // YYYY-MM-DD
  nextFollowUpDate?: string | null; // YYYY-MM-DD
  notes?: string;
  customValues: Record<string, string>;
  createdAt: number;
  updatedAt: number;
}

export interface OfiProject {
  id: string;
  name: string;
  icon: string;
  settings: WorkspaceSettings;
  crmConfig: CRMConfig;
  sectors: string[];
  createdAt: number;
  updatedAt: number;
}

interface AppState {
  user: any | null;
  hasOnboarded: boolean;
  businessContext: BusinessContext | null;
  sectors: string[];
  activeSector: string | null;
  sectorMemories: Record<string, SectorMemory>;
  sectorDashboards: Record<string, any>;
  
  pendingTasks: PendingTask[];
  completedTasks: PendingTask[];
  chatThreads: ChatThread[];
  activeThreadId: string | null;

  // Multi-Project / Holding State
  projects: OfiProject[];
  activeProjectId: string;

  // Workspace State
  activeWorkspaceView: 'command_center' | 'workspace';
  activeWorkspaceSection: WorkspaceSection;
  workspaceFolders: WorkspaceFolder[];
  workspaceDocs: WorkspaceDocument[];
  workspaceTasks: WorkspaceTask[];
  workspaceCalendarEvents: CalendarEvent[];
  workspaceCRMContacts: CRMContact[];
  workspaceCRMConfig: CRMConfig;
  workspaceSettings: WorkspaceSettings;
  activeDocId: string | null;
  activeFolderId: string | null;
  workspaceSearchQuery: string;
  workspaceSyncStatus: WorkspaceSyncStatus;
  workspaceSyncError: string | null;
  workspaceLoadedForUserId: string | null;

  setUser: (user: any | null) => void;
  setOnboarded: (status: boolean) => void;
  setBusinessContext: (context: BusinessContext) => void;
  addSector: (sector: string) => void;
  setActiveSector: (sector: string | null) => void;
  setSectorMemory: (sector: string, memory: SectorMemory) => void;
  appendSectorNote: (sector: string, note: string) => void;
  mergeSectorData: (sector: string, kpis?: any[], campaigns?: any[], kpisToRemove?: string[]) => void;
  setSectorDashboard: (sector: string, dashboardData: any) => void;

  addPendingTask: (task: PendingTask) => void;
  resolveTask: (taskId: string, resolution: 'approved' | 'rejected') => void;
  setActiveThread: (id: string | null) => void;
  addChatMessage: (threadId: string, message: ChatMessage) => void;
  createThread: (title: string, initialMessage: ChatMessage) => string;
  deleteMessageAndRollback: (threadId: string, messageId: string) => void;

  // Workspace Actions
  setActiveWorkspaceView: (view: 'command_center' | 'workspace') => void;
  setActiveWorkspaceSection: (section: WorkspaceSection) => void;
  loadWorkspaceFromCloud: (userId: string, force?: boolean) => Promise<void>;
  flushWorkspaceSync: () => void;
  createFolder: (name: string, parentId?: string | null, icon?: string) => string;
  renameFolder: (id: string, name: string) => void;
  moveFolder: (id: string, newParentId: string | null) => boolean;
  deleteFolder: (id: string) => void;
  createDocument: (title?: string, folderId?: string | null, initialBlocks?: DocBlock[], icon?: string) => string;
  updateDocument: (id: string, updates: Partial<WorkspaceDocument>) => void;
  deleteDocument: (id: string) => void;
  toggleFavoriteDoc: (id: string) => void;
  setActiveDoc: (id: string | null) => void;
  setActiveFolder: (id: string | null) => void;
  setWorkspaceSearchQuery: (query: string) => void;
  duplicateDocument: (id: string) => string;

  // Workspace Tasks Actions
  addWorkspaceTask: (
    title: string,
    options?: { priority?: TaskPriority; dueDate?: string | null; folderId?: string | null; notes?: string }
  ) => string;
  toggleWorkspaceTask: (id: string) => void;
  updateWorkspaceTask: (id: string, updates: Partial<WorkspaceTask>) => void;
  deleteWorkspaceTask: (id: string) => void;
  clearCompletedWorkspaceTasks: () => void;

  // Calendar Actions
  addCalendarEvent: (
    title: string,
    date: string,
    options?: { time?: string; color?: CalendarEventColor; notes?: string; contactId?: string | null; folderId?: string | null }
  ) => string;
  updateCalendarEvent: (id: string, updates: Partial<CalendarEvent>) => void;
  deleteCalendarEvent: (id: string) => void;

  // CRM Actions
  addCRMContact: (data: Omit<CRMContact, 'id' | 'createdAt' | 'updatedAt'>) => string;
  updateCRMContact: (id: string, updates: Partial<CRMContact>) => void;
  deleteCRMContact: (id: string) => void;
  logCRMContactToday: (id: string) => void;
  updateCRMConfig: (config: CRMConfig) => void;

  // Office Settings & Blueprints
  updateWorkspaceSettings: (updates: Partial<WorkspaceSettings>) => void;
  applyWorkspaceBlueprint: (blueprint: WorkspaceBlueprint, mode?: 'merge' | 'replace') => void;

  // Multi-Project / Office Switcher Actions
  setActiveProject: (projectId: string) => void;
  createProject: (name: string, icon?: string, blueprint?: WorkspaceBlueprint) => string;
  renameProject: (projectId: string, name: string, icon?: string) => void;
  deleteProject: (projectId: string) => void;
}

const defaultCRMConfig: CRMConfig = {
  statuses: ['Lead', 'Contactado', 'En negociación', 'Cliente activo', 'Pausado'],
  customFields: [
    { id: 'cf-ciudad', label: 'Ciudad / Zona', type: 'text', showInTable: true },
    { id: 'cf-origen', label: 'Canal / Origen', type: 'text', showInTable: false }
  ]
};

const defaultDocs: WorkspaceDocument[] = [
  {
    id: 'doc-welcome',
    title: 'Bienvenido a Ofi',
    icon: '👋',
    coverImage: 'linear-gradient(135deg, #4f46e5 0%, #06b6d4 100%)',
    folderId: null,
    isFavorite: true,
    isArchived: false,
    rawTextPreview: 'Organiza todo tu negocio en un solo lugar. Crea páginas, notas, tareas y procedimientos.',
    tags: ['Inicio', 'Guía'],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    lastViewedAt: Date.now(),
    blocks: [
      { id: 'b-1', type: 'heading_1', content: 'Bienvenido a tu Oficina Virtual' },
      { id: 'b-2', type: 'callout', content: '💡 Tu centro privado de notas, procedimientos, tareas, calendario y CRM. Todo se guarda automáticamente sin consumir tokens de IA.', properties: { icon: '💡' } },
      { id: 'b-3', type: 'heading_2', content: '¿Qué puedes hacer aquí?' },
      { id: 'b-4', type: 'todo', content: 'Crea tus propias carpetas y subcarpetas en el menú lateral para organizar tus proyectos', checked: false },
      { id: 'b-5', type: 'todo', content: 'Escribe "/" en cualquier línea para insertar tareas, encabezados, citas, listas o imágenes', checked: false },
      { id: 'b-6', type: 'todo', content: 'Crea una página nueva y prueba aplicar una plantilla de negocio con 1 clic (OKRs, SOPs, Briefs)', checked: false },
      { id: 'b-7', type: 'todo', content: 'Pídele a SecretarIA que redacte o resuma bajo demanda haciendo clic en "SecretarIA" arriba a la derecha', checked: false },
      { id: 'b-8', type: 'todo', content: 'Usa la barra de búsqueda en el panel lateral para localizar cualquier dato, contacto o nota al instante', checked: false },
      { id: 'b-9', type: 'divider', content: '' },
      { id: 'b-10', type: 'callout', content: '🧠 Memoria viva de Ofi: Lo que guardes aquí sirve como contexto real cuando hables con SecretarIA en la pestaña Operación, para que ejecute tareas, agende eventos y te responda sin repetir explicaciones.', properties: { icon: '🧠' } },
      { id: 'b-11', type: 'quote', content: '“Un sistema simple que se ejecuta supera siempre a uno complejo que nadie usa.”' }
    ]
  }
];

const getInitialFolders = (): WorkspaceFolder[] => {
  const cleanVersion = localStorage.getItem('ejec_workspace_clean_init_v4');
  if (!cleanVersion) {
    localStorage.setItem('ejec_workspace_clean_init_v4', 'true');
    localStorage.setItem('ejec_workspace_folders', JSON.stringify([]));
    localStorage.setItem('ejec_workspace_docs', JSON.stringify(defaultDocs));
    localStorage.setItem('ejec_active_doc_id', 'doc-welcome');
    return [];
  }
  return JSON.parse(localStorage.getItem('ejec_workspace_folders') || '[]');
};

const getInitialDocs = (): WorkspaceDocument[] => {
  const cleanVersion = localStorage.getItem('ejec_workspace_clean_init_v4');
  if (!cleanVersion) {
    return defaultDocs;
  }
  return JSON.parse(localStorage.getItem('ejec_workspace_docs') || JSON.stringify(defaultDocs));
};

const getInitialSectors = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem('ejec_sectors') || '["Estrategia", "Marketing", "Ventas", "Operaciones", "Tecnología", "Finanzas"]');
  } catch {
    return ['Estrategia', 'Marketing', 'Ventas', 'Operaciones', 'Tecnología', 'Finanzas'];
  }
};

const getInitialCRMConfig = (): CRMConfig => {
  try {
    const saved = localStorage.getItem('ejec_workspace_crm_config');
    return saved ? JSON.parse(saved) : defaultCRMConfig;
  } catch {
    return defaultCRMConfig;
  }
};

const getInitialWorkspaceSettings = (): WorkspaceSettings => {
  try {
    const saved = localStorage.getItem('ejec_workspace_settings');
    return saved ? { ...DEFAULT_WORKSPACE_SETTINGS, ...JSON.parse(saved) } : DEFAULT_WORKSPACE_SETTINGS;
  } catch {
    return DEFAULT_WORKSPACE_SETTINGS;
  }
};

const getInitialProjects = (): OfiProject[] => {
  try {
    const saved = localStorage.getItem('ejec_workspace_projects');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  const now = Date.now();
  return [
    {
      id: 'default',
      name: 'Mi Oficina',
      icon: '🏢',
      settings: getInitialWorkspaceSettings(),
      crmConfig: getInitialCRMConfig(),
      sectors: getInitialSectors(),
      createdAt: now,
      updatedAt: now
    }
  ];
};

const initialProjects = getInitialProjects();
const savedActiveProjectId = localStorage.getItem('ejec_active_project_id');
const initialActiveProject =
  initialProjects.find(p => p.id === savedActiveProjectId) || initialProjects[0];

export const useStore = create<AppState>((set, get) => ({
  user: null,
  hasOnboarded: false,
  businessContext: null,
  sectors: initialActiveProject.sectors,
  activeSector: null,
  sectorMemories: JSON.parse(localStorage.getItem('ejec_sector_memories') || '{}'),
  sectorDashboards: JSON.parse(localStorage.getItem('ejec_sector_dashboards') || '{}'),
  pendingTasks: JSON.parse(localStorage.getItem('ejec_pending_tasks') || '[]'),
  completedTasks: JSON.parse(localStorage.getItem('ejec_completed_tasks') || '[]'),
  chatThreads: JSON.parse(localStorage.getItem('ejec_chat_threads') || '[]'),
  activeThreadId: localStorage.getItem('ejec_active_thread_id') || null,

  // Multi-Project / Holding State
  projects: initialProjects,
  activeProjectId: initialActiveProject.id,

  // Workspace Initial State (Workspace es la sección principal por defecto)
  activeWorkspaceView: 'workspace',
  activeWorkspaceSection: 'documents',
  workspaceFolders: getInitialFolders(),
  workspaceDocs: getInitialDocs(),
  workspaceTasks: (() => {
    try {
      return JSON.parse(localStorage.getItem('ejec_workspace_tasks') || '[]');
    } catch {
      return [];
    }
  })(),
  workspaceCalendarEvents: (() => {
    try {
      return JSON.parse(localStorage.getItem('ejec_workspace_calendar_events') || '[]');
    } catch {
      return [];
    }
  })(),
  workspaceCRMContacts: (() => {
    try {
      return JSON.parse(localStorage.getItem('ejec_workspace_crm_contacts') || '[]');
    } catch {
      return [];
    }
  })(),
  workspaceCRMConfig: initialActiveProject.crmConfig,
  workspaceSettings: initialActiveProject.settings,
  activeDocId: localStorage.getItem('ejec_active_doc_id') || 'doc-welcome',
  activeFolderId: null,
  workspaceSearchQuery: '',
  workspaceSyncStatus: 'idle',
  workspaceSyncError: null,
  workspaceLoadedForUserId: null,

  setUser: (user) => set(() => ({
    user,
    ...(user ? {} : { workspaceLoadedForUserId: null, workspaceSyncStatus: 'idle' as WorkspaceSyncStatus })
  })),
  setOnboarded: (status) => set({ hasOnboarded: status }),
  setBusinessContext: (context) => set({ businessContext: context, hasOnboarded: true }),
  addSector: (sector) => set((state) => {
    const newSectors = [...state.sectors, sector];
    localStorage.setItem('ejec_sectors', JSON.stringify(newSectors));
    return { sectors: newSectors };
  }),
  setActiveSector: (sector) => set({ activeSector: sector }),
  setSectorMemory: (sector, memory) => set((state) => {
    const newMemories = { ...state.sectorMemories, [sector]: memory };
    localStorage.setItem('ejec_sector_memories', JSON.stringify(newMemories));
    return { sectorMemories: newMemories };
  }),
  appendSectorNote: (sector, note) => set((state) => {
    const currentMemory = state.sectorMemories[sector] || { kpis: [], campaigns: [], notes: '', dataSources: [] };
    const datePrefix = new Date().toLocaleDateString();
    const newNotes = currentMemory.notes ? `${currentMemory.notes}\n[${datePrefix}] Nuevo evento: ${note}` : `[${datePrefix}] Nuevo evento: ${note}`;
    const newMemories = { ...state.sectorMemories, [sector]: { ...currentMemory, notes: newNotes } };
    localStorage.setItem('ejec_sector_memories', JSON.stringify(newMemories));
    return { sectorMemories: newMemories };
  }),
  mergeSectorData: (sector, kpis = [], campaigns = [], kpisToRemove: string[] = []) => set((state) => {
    const currentMemory = state.sectorMemories[sector] || { kpis: [], campaigns: [], notes: '', dataSources: [] };
    
    let newKpis = [...currentMemory.kpis];

    // Remove first
    if (kpisToRemove && kpisToRemove.length > 0) {
      newKpis = newKpis.filter(k => !kpisToRemove.some(rem => rem.toLowerCase() === k.name.toLowerCase()));
    }

    // Then update or add
    kpis.forEach(newKpi => {
      const existingIdx = newKpis.findIndex(k => k.name.toLowerCase() === newKpi.name.toLowerCase());
      if (existingIdx >= 0) {
        newKpis[existingIdx].value = newKpi.value;
      } else {
        newKpis.push({ id: Date.now().toString() + Math.random(), name: newKpi.name, value: newKpi.value });
      }
    });

    let newCampaigns = [...currentMemory.campaigns];
    campaigns.forEach(newCamp => {
      const existingIdx = newCampaigns.findIndex(c => c.name.toLowerCase() === newCamp.name.toLowerCase());
      if (existingIdx >= 0) {
        newCampaigns[existingIdx].status = newCamp.status;
      } else {
        newCampaigns.push({ id: Date.now().toString() + Math.random(), name: newCamp.name, status: newCamp.status });
      }
    });

    const newMemories = { 
      ...state.sectorMemories, 
      [sector]: { 
        ...currentMemory, 
        kpis: newKpis,
        campaigns: newCampaigns
      } 
    };
    localStorage.setItem('ejec_sector_memories', JSON.stringify(newMemories));
    return { sectorMemories: newMemories };
  }),
  setSectorDashboard: (sector, dashboardData) => set((state) => {
    const newDashboards = { ...state.sectorDashboards, [sector]: dashboardData };
    localStorage.setItem('ejec_sector_dashboards', JSON.stringify(newDashboards));
    return { sectorDashboards: newDashboards };
  }),

  // Autonomous actions
  addPendingTask: (task) => set((state) => {
    const taggedTask: PendingTask = { ...task, projectId: task.projectId || state.activeProjectId };
    const newTasks = [taggedTask, ...state.pendingTasks];
    safeSetItem('ejec_pending_tasks', JSON.stringify(newTasks));
    return { pendingTasks: newTasks };
  }),
  resolveTask: (taskId, resolution) => set((state) => {
    const task = state.pendingTasks.find(t => t.id === taskId);
    if (!task) return state;
    const resolvedTask = { ...task, status: resolution };
    
    const newPending = state.pendingTasks.filter(t => t.id !== taskId);
    const newCompleted = [resolvedTask, ...state.completedTasks];
    
    let newMemories = { ...state.sectorMemories };

    if (resolution === 'approved' && task.source !== 'Asistente') {
      const currentMemory = newMemories[task.source] || { kpis: [], campaigns: [], notes: '', dataSources: [] };
      newMemories[task.source] = {
        ...currentMemory,
        campaigns: [...currentMemory.campaigns, { id: task.id, name: task.title, status: 'Activa' }]
      };
      localStorage.setItem('ejec_sector_memories', JSON.stringify(newMemories));
    }
    
    localStorage.setItem('ejec_pending_tasks', JSON.stringify(newPending));
    localStorage.setItem('ejec_completed_tasks', JSON.stringify(newCompleted));
    return { pendingTasks: newPending, completedTasks: newCompleted, sectorMemories: newMemories };
  }),

  // Chat Threads
  setActiveThread: (id) => set(() => {
    if (id) localStorage.setItem('ejec_active_thread_id', id);
    else localStorage.removeItem('ejec_active_thread_id');
    return { activeThreadId: id };
  }),
  createThread: (title, initialMessage) => {
    const id = Date.now().toString();
    const newThread: ChatThread = {
      id,
      projectId: get().activeProjectId,
      title,
      messages: [initialMessage],
      updatedAt: Date.now()
    };
    set((state) => {
      const newThreads = [newThread, ...state.chatThreads];
      localStorage.setItem('ejec_chat_threads', JSON.stringify(newThreads));
      localStorage.setItem('ejec_active_thread_id', id);
      return { chatThreads: newThreads, activeThreadId: id };
    });
    return id;
  },
  addChatMessage: (threadId, message) => set((state) => {
    const threadIndex = state.chatThreads.findIndex(t => t.id === threadId);
    if (threadIndex === -1) return state;

    const updatedThread = {
      ...state.chatThreads[threadIndex],
      messages: [...state.chatThreads[threadIndex].messages, message],
      updatedAt: Date.now()
    };

    const newThreads = [...state.chatThreads];
    newThreads[threadIndex] = updatedThread;
    
    // Move updated thread to top
    newThreads.sort((a, b) => b.updatedAt - a.updatedAt);
    
    localStorage.setItem('ejec_chat_threads', JSON.stringify(newThreads));
    return { chatThreads: newThreads };
  }),
  deleteMessageAndRollback: (threadId, messageId) => set((state) => {
    const threadIndex = state.chatThreads.findIndex(t => t.id === threadId);
    if (threadIndex === -1) return state;

    const thread = state.chatThreads[threadIndex];
    const msgIndex = thread.messages.findIndex(m => m.id === messageId);
    if (msgIndex === -1) return state;

    // Remove the message and all subsequent messages (since editing goes back in time)
    const newMessages = thread.messages.slice(0, msgIndex);
    
    const updatedThread = {
      ...thread,
      messages: newMessages,
      updatedAt: Date.now()
    };

    const newThreads = [...state.chatThreads];
    newThreads[threadIndex] = updatedThread;
    localStorage.setItem('ejec_chat_threads', JSON.stringify(newThreads));
    
    return { chatThreads: newThreads };
  }),

  // Workspace Actions
  setActiveWorkspaceView: (view) => set({ activeWorkspaceView: view }),
  setActiveWorkspaceSection: (section) => set({ activeWorkspaceSection: section }),

  loadWorkspaceFromCloud: async (userId, force = false) => {
    if (!userId) return;
    if (!force && get().workspaceLoadedForUserId === userId) return;

    set({ workspaceSyncStatus: 'loading', workspaceSyncError: null });
    const [res, tasksRes, calRes, crmRes, settingsRes, projectsRes] = await Promise.all([
      fetchWorkspaceFromSupabase(userId),
      fetchWorkspaceTasksFromSupabase(userId),
      fetchCalendarEventsFromSupabase(userId),
      fetchCRMFromSupabase(userId),
      fetchWorkspaceSettingsFromSupabase(userId),
      fetchProjectsFromSupabase(userId)
    ]);

    if (res.status === 'setup_required') {
      set({
        workspaceSyncStatus: 'setup_required',
        workspaceSyncError: res.errorMessage || 'Ejecuta supabase_workspace.sql en Supabase.'
      });
      return;
    }

    if (res.status === 'error') {
      set({
        workspaceSyncStatus: 'error',
        workspaceSyncError: res.errorMessage || 'Error al sincronizar con Supabase.'
      });
      return;
    }

    // Sincronizar tareas, calendario y CRM en paralelo (graceful fallback si faltan tablas nuevas)
    let resolvedTasks = get().workspaceTasks;
    if (tasksRes.status === 'ok') {
      if (tasksRes.tasks.length === 0 && resolvedTasks.length > 0) {
        void upsertTasksBatchInSupabase(userId, resolvedTasks);
      } else {
        resolvedTasks = tasksRes.tasks;
        safeSetItem('ejec_workspace_tasks', JSON.stringify(resolvedTasks));
      }
    }

    let resolvedEvents = get().workspaceCalendarEvents;
    if (calRes.status === 'ok') {
      if (calRes.events.length === 0 && resolvedEvents.length > 0) {
        void upsertCalendarEventsBatchInSupabase(userId, resolvedEvents);
      } else {
        resolvedEvents = calRes.events;
        safeSetItem('ejec_workspace_calendar_events', JSON.stringify(resolvedEvents));
      }
    }

    let resolvedContacts = get().workspaceCRMContacts;
    let resolvedCRMConfig = get().workspaceCRMConfig;
    if (crmRes.status === 'ok') {
      if (crmRes.contacts.length === 0 && resolvedContacts.length > 0) {
        void upsertCRMContactsBatchInSupabase(userId, resolvedContacts);
      } else {
        resolvedContacts = crmRes.contacts;
        safeSetItem('ejec_workspace_crm_contacts', JSON.stringify(resolvedContacts));
      }
      if (crmRes.config && crmRes.config.statuses.length > 0) {
        resolvedCRMConfig = crmRes.config;
        safeSetItem('ejec_workspace_crm_config', JSON.stringify(resolvedCRMConfig));
      } else {
        void upsertCRMConfigInSupabase(userId, resolvedCRMConfig);
      }
    }

    let resolvedSettings = get().workspaceSettings;
    if (settingsRes.status === 'ok') {
      if (settingsRes.settings) {
        resolvedSettings = { ...DEFAULT_WORKSPACE_SETTINGS, ...settingsRes.settings };
        safeSetItem('ejec_workspace_settings', JSON.stringify(resolvedSettings));
      } else {
        void upsertWorkspaceSettingsInSupabase(userId, resolvedSettings);
      }
    }

    let resolvedProjects = get().projects;
    let resolvedActiveProjectId = get().activeProjectId;
    if (projectsRes.status === 'ok') {
      if (projectsRes.projects.length === 0 && resolvedProjects.length > 0) {
        void upsertProjectsBatchInSupabase(userId, resolvedProjects);
      } else if (projectsRes.projects.length > 0) {
        resolvedProjects = projectsRes.projects;
        safeSetItem('ejec_workspace_projects', JSON.stringify(resolvedProjects));
        if (!resolvedProjects.some(p => p.id === resolvedActiveProjectId)) {
          resolvedActiveProjectId = resolvedProjects[0].id;
          safeSetItem('ejec_active_project_id', resolvedActiveProjectId);
        }
        const activeProj = resolvedProjects.find(p => p.id === resolvedActiveProjectId);
        if (activeProj) {
          resolvedSettings = activeProj.settings;
          resolvedCRMConfig = activeProj.crmConfig;
        }
      }
    }

    if (res.folders.length === 0 && res.docs.length === 0) {
      // Primera sincronización: migramos el contenido local actual (o la guía de bienvenida) a Supabase
      const currentFolders = get().workspaceFolders;
      const currentDocs = get().workspaceDocs.length > 0 ? get().workspaceDocs : defaultDocs;

      const [fUp, dUp] = await Promise.all([
        upsertFoldersBatchInSupabase(userId, currentFolders),
        upsertDocumentsBatchInSupabase(userId, currentDocs)
      ]);

      if (!fUp.ok || !dUp.ok) {
        set({
          workspaceSyncStatus: (fUp.setupRequired || dUp.setupRequired) ? 'setup_required' : 'error',
          workspaceSyncError: 'No se pudieron subir los datos iniciales a Supabase.'
        });
        return;
      }

      safeSetItem('ejec_workspace_clean_init_v4', 'true');
      safeSetItem('ejec_workspace_folders', JSON.stringify(currentFolders));
      safeSetItem('ejec_workspace_docs', JSON.stringify(currentDocs));

      set({
        workspaceFolders: currentFolders,
        workspaceDocs: currentDocs,
        workspaceTasks: resolvedTasks,
        workspaceCalendarEvents: resolvedEvents,
        workspaceCRMContacts: resolvedContacts,
        workspaceCRMConfig: resolvedCRMConfig,
        workspaceSettings: resolvedSettings,
        projects: resolvedProjects,
        activeProjectId: resolvedActiveProjectId,
        activeDocId: currentDocs.some(d => d.id === get().activeDocId) ? get().activeDocId : (currentDocs[0]?.id || null),
        workspaceLoadedForUserId: userId,
        workspaceSyncStatus: 'synced',
        workspaceSyncError: null
      });
      return;
    }

    // Supabase tiene datos: los usamos como fuente de verdad y actualizamos caché local
    const nextActiveId = res.docs.some(d => d.id === get().activeDocId)
      ? get().activeDocId
      : (res.docs[0]?.id || null);

    safeSetItem('ejec_workspace_clean_init_v4', 'true');
    safeSetItem('ejec_workspace_folders', JSON.stringify(res.folders));
    safeSetItem('ejec_workspace_docs', JSON.stringify(res.docs));
    if (nextActiveId) {
      safeSetItem('ejec_active_doc_id', nextActiveId);
    }

    set({
      workspaceFolders: res.folders,
      workspaceDocs: res.docs,
      workspaceTasks: resolvedTasks,
      workspaceCalendarEvents: resolvedEvents,
      workspaceCRMContacts: resolvedContacts,
      workspaceCRMConfig: resolvedCRMConfig,
      workspaceSettings: resolvedSettings,
      projects: resolvedProjects,
      activeProjectId: resolvedActiveProjectId,
      activeDocId: nextActiveId,
      workspaceLoadedForUserId: userId,
      workspaceSyncStatus: 'synced',
      workspaceSyncError: null
    });
  },

  flushWorkspaceSync: () => {
    const userId = get().user?.id;
    if (!userId) return;
    const pendingIds = Object.keys(pendingDocSyncTimers);
    if (pendingIds.length === 0) return;

    pendingIds.forEach(docId => {
      clearTimeout(pendingDocSyncTimers[docId]);
      delete pendingDocSyncTimers[docId];
      const latestDoc = get().workspaceDocs.find(d => d.id === docId);
      if (latestDoc) {
        void upsertDocumentInSupabase(userId, latestDoc);
      }
    });
  },

  createFolder: (name, parentId = null, icon = '📁') => {
    const id = 'folder-' + Date.now().toString() + Math.random().toString(36).substring(2, 6);
    const newFolder: WorkspaceFolder = {
      id,
      projectId: get().activeProjectId,
      name,
      icon,
      parentId,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    set((state) => {
      const newFolders = [...state.workspaceFolders, newFolder];
      safeSetItem('ejec_workspace_folders', JSON.stringify(newFolders));
      return { workspaceFolders: newFolders, activeFolderId: id };
    });

    const userId = get().user?.id;
    if (userId) {
      set({ workspaceSyncStatus: 'saving' });
      upsertFolderInSupabase(userId, newFolder).then(res => {
        set({
          workspaceSyncStatus: res.ok ? 'synced' : (res.setupRequired ? 'setup_required' : 'error')
        });
      });
    }
    return id;
  },

  renameFolder: (id, name) => {
    let updatedFolder: WorkspaceFolder | null = null;
    set((state) => {
      const newFolders = state.workspaceFolders.map(f => {
        if (f.id !== id) return f;
        updatedFolder = { ...f, name, updatedAt: Date.now() };
        return updatedFolder;
      });
      safeSetItem('ejec_workspace_folders', JSON.stringify(newFolders));
      return { workspaceFolders: newFolders };
    });

    const userId = get().user?.id;
    if (userId && updatedFolder) {
      set({ workspaceSyncStatus: 'saving' });
      upsertFolderInSupabase(userId, updatedFolder).then(res => {
        set({
          workspaceSyncStatus: res.ok ? 'synced' : (res.setupRequired ? 'setup_required' : 'error')
        });
      });
    }
  },

  moveFolder: (id, newParentId) => {
    const state = get();
    const targetFolder = state.workspaceFolders.find(f => f.id === id);
    if (!targetFolder) return false;

    const normalizedParent = newParentId || null;
    if ((targetFolder.parentId || null) === normalizedParent) return false;

    // Prevent moving a folder into itself or any of its descendants (cycle check)
    if (normalizedParent) {
      let cursor: string | null = normalizedParent;
      const visited = new Set<string>();
      while (cursor) {
        if (cursor === id) return false;
        if (visited.has(cursor)) break;
        visited.add(cursor);
        const parentObj = state.workspaceFolders.find(f => f.id === cursor);
        cursor = parentObj?.parentId || null;
      }
    }

    let updatedFolder: WorkspaceFolder | null = null;
    set((curr) => {
      const newFolders = curr.workspaceFolders.map(f => {
        if (f.id !== id) return f;
        updatedFolder = { ...f, parentId: normalizedParent, updatedAt: Date.now() };
        return updatedFolder;
      });
      safeSetItem('ejec_workspace_folders', JSON.stringify(newFolders));
      return { workspaceFolders: newFolders };
    });

    const userId = get().user?.id;
    if (userId && updatedFolder) {
      set({ workspaceSyncStatus: 'saving' });
      upsertFolderInSupabase(userId, updatedFolder).then(res => {
        set({
          workspaceSyncStatus: res.ok ? 'synced' : (res.setupRequired ? 'setup_required' : 'error')
        });
      });
    }
    return true;
  },

  deleteFolder: (id) => {
    const removedFolderIds: string[] = [];
    const affectedDocs: WorkspaceDocument[] = [];

    set((state) => {
      // Collect the target folder and ALL nested descendant subfolders
      const removedSet = new Set<string>([id]);
      let added = true;
      while (added) {
        added = false;
        state.workspaceFolders.forEach(f => {
          if (f.parentId && removedSet.has(f.parentId) && !removedSet.has(f.id)) {
            removedSet.add(f.id);
            added = true;
          }
        });
      }
      removedSet.forEach(fid => removedFolderIds.push(fid));

      const newFolders = state.workspaceFolders.filter(f => !removedSet.has(f.id));
      // Unlink docs that were in this folder or any descendant subfolder
      const newDocs = state.workspaceDocs.map(d => {
        if (d.folderId && removedSet.has(d.folderId)) {
          const updated = { ...d, folderId: null, updatedAt: Date.now() };
          affectedDocs.push(updated);
          return updated;
        }
        return d;
      });
      safeSetItem('ejec_workspace_folders', JSON.stringify(newFolders));
      safeSetItem('ejec_workspace_docs', JSON.stringify(newDocs));
      return { 
        workspaceFolders: newFolders, 
        workspaceDocs: newDocs, 
        activeFolderId: state.activeFolderId && removedSet.has(state.activeFolderId) ? null : state.activeFolderId 
      };
    });

    const userId = get().user?.id;
    if (userId && removedFolderIds.length > 0) {
      set({ workspaceSyncStatus: 'saving' });
      Promise.all([
        deleteFolderInSupabase(userId, removedFolderIds),
        upsertDocumentsBatchInSupabase(userId, affectedDocs)
      ]).then(([fRes, dRes]) => {
        const ok = fRes.ok && dRes.ok;
        const setupRequired = fRes.setupRequired || dRes.setupRequired;
        set({
          workspaceSyncStatus: ok ? 'synced' : (setupRequired ? 'setup_required' : 'error')
        });
      });
    }
  },

  createDocument: (title = 'Sin título', folderId = null, initialBlocks, icon = '📄') => {
    const id = 'doc-' + Date.now().toString() + Math.random().toString(36).substring(2, 6);
    const defaultBlockList: DocBlock[] = initialBlocks && initialBlocks.length > 0 ? initialBlocks : [
      { id: 'b-' + Date.now().toString(), type: 'paragraph', content: '' }
    ];

    const rawPreview = defaultBlockList.map(b => b.content).filter(Boolean).join(' ').substring(0, 200);

    const newDoc: WorkspaceDocument = {
      id,
      projectId: get().activeProjectId,
      title,
      icon,
      folderId,
      isFavorite: false,
      isArchived: false,
      blocks: defaultBlockList,
      rawTextPreview: rawPreview,
      tags: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lastViewedAt: Date.now()
    };

    set((state) => {
      const newDocs = [newDoc, ...state.workspaceDocs];
      safeSetItem('ejec_workspace_docs', JSON.stringify(newDocs));
      safeSetItem('ejec_active_doc_id', id);
      return { workspaceDocs: newDocs, activeDocId: id, activeWorkspaceSection: 'documents' };
    });

    const userId = get().user?.id;
    if (userId) {
      set({ workspaceSyncStatus: 'saving' });
      upsertDocumentInSupabase(userId, newDoc).then(res => {
        set({
          workspaceSyncStatus: res.ok ? 'synced' : (res.setupRequired ? 'setup_required' : 'error')
        });
      });
    }
    return id;
  },

  updateDocument: (id, updates) => {
    set((state) => {
      const newDocs = state.workspaceDocs.map(doc => {
        if (doc.id !== id) return doc;
        const updated = { ...doc, ...updates, updatedAt: Date.now() };
        if (updates.blocks) {
          updated.rawTextPreview = updates.blocks
            .map(b => (b.content || '').replace(/<[^>]*>/g, ''))
            .filter(Boolean)
            .join(' ')
            .substring(0, 300);
        }
        return updated;
      });
      safeSetItem('ejec_workspace_docs', JSON.stringify(newDocs));
      return { workspaceDocs: newDocs };
    });

    const userId = get().user?.id;
    if (userId) {
      if (get().workspaceSyncStatus !== 'setup_required') {
        set({ workspaceSyncStatus: 'saving' });
      }
      if (pendingDocSyncTimers[id]) {
        clearTimeout(pendingDocSyncTimers[id]);
      }
      pendingDocSyncTimers[id] = setTimeout(() => {
        delete pendingDocSyncTimers[id];
        const latestDoc = get().workspaceDocs.find(d => d.id === id);
        if (!latestDoc) return;
        upsertDocumentInSupabase(userId, latestDoc).then(res => {
          set({
            workspaceSyncStatus: res.ok ? 'synced' : (res.setupRequired ? 'setup_required' : 'error')
          });
        });
      }, 450);
    }
  },

  deleteDocument: (id) => {
    if (pendingDocSyncTimers[id]) {
      clearTimeout(pendingDocSyncTimers[id]);
      delete pendingDocSyncTimers[id];
    }

    set((state) => {
      const newDocs = state.workspaceDocs.filter(d => d.id !== id);
      const nextActiveId = state.activeDocId === id ? (newDocs[0]?.id || null) : state.activeDocId;
      safeSetItem('ejec_workspace_docs', JSON.stringify(newDocs));
      if (nextActiveId) {
        safeSetItem('ejec_active_doc_id', nextActiveId);
      } else {
        safeRemoveItem('ejec_active_doc_id');
      }
      return { workspaceDocs: newDocs, activeDocId: nextActiveId };
    });

    const userId = get().user?.id;
    if (userId) {
      set({ workspaceSyncStatus: 'saving' });
      deleteDocumentInSupabase(userId, id).then(res => {
        set({
          workspaceSyncStatus: res.ok ? 'synced' : (res.setupRequired ? 'setup_required' : 'error')
        });
      });
    }
  },

  toggleFavoriteDoc: (id) => {
    let updatedDoc: WorkspaceDocument | null = null;
    set((state) => {
      const newDocs = state.workspaceDocs.map(d => {
        if (d.id !== id) return d;
        updatedDoc = { ...d, isFavorite: !d.isFavorite, updatedAt: Date.now() };
        return updatedDoc;
      });
      safeSetItem('ejec_workspace_docs', JSON.stringify(newDocs));
      return { workspaceDocs: newDocs };
    });

    const userId = get().user?.id;
    if (userId && updatedDoc) {
      set({ workspaceSyncStatus: 'saving' });
      upsertDocumentInSupabase(userId, updatedDoc).then(res => {
        set({
          workspaceSyncStatus: res.ok ? 'synced' : (res.setupRequired ? 'setup_required' : 'error')
        });
      });
    }
  },

  setActiveDoc: (id) => {
    if (id) safeSetItem('ejec_active_doc_id', id);
    set((state) => {
      const newDocs = state.workspaceDocs.map(d => d.id === id ? { ...d, lastViewedAt: Date.now() } : d);
      safeSetItem('ejec_workspace_docs', JSON.stringify(newDocs));
      return { activeDocId: id, workspaceDocs: newDocs, activeWorkspaceSection: 'documents' };
    });
  },

  setActiveFolder: (id) => set({ activeFolderId: id }),

  setWorkspaceSearchQuery: (query) => set({ workspaceSearchQuery: query }),

  duplicateDocument: (id) => {
    let newId = '';
    let clonedDocRef: WorkspaceDocument | null = null;
    set((state) => {
      const doc = state.workspaceDocs.find(d => d.id === id);
      if (!doc) return state;
      newId = 'doc-' + Date.now().toString() + Math.random().toString(36).substring(2, 6);
      const clonedDoc: WorkspaceDocument = {
        ...doc,
        id: newId,
        title: `${doc.title} (Copia)`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        lastViewedAt: Date.now(),
        blocks: doc.blocks.map(b => ({ ...b, id: 'b-' + Math.random().toString(36).substring(2, 9) }))
      };
      clonedDocRef = clonedDoc;
      const newDocs = [clonedDoc, ...state.workspaceDocs];
      safeSetItem('ejec_workspace_docs', JSON.stringify(newDocs));
      safeSetItem('ejec_active_doc_id', newId);
      return { workspaceDocs: newDocs, activeDocId: newId, activeWorkspaceSection: 'documents' };
    });

    const userId = get().user?.id;
    if (userId && clonedDocRef) {
      set({ workspaceSyncStatus: 'saving' });
      upsertDocumentInSupabase(userId, clonedDocRef).then(res => {
        set({
          workspaceSyncStatus: res.ok ? 'synced' : (res.setupRequired ? 'setup_required' : 'error')
        });
      });
    }
    return newId;
  },

  // Workspace Tasks Actions
  addWorkspaceTask: (title, options = {}) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return '';
    const id = 'wtask-' + Date.now().toString() + Math.random().toString(36).substring(2, 6);
    const now = Date.now();
    const newTask: WorkspaceTask = {
      id,
      projectId: get().activeProjectId,
      title: cleanTitle,
      notes: options.notes?.trim() || undefined,
      completed: false,
      priority: options.priority || 'medium',
      dueDate: options.dueDate ?? null,
      folderId: options.folderId ?? null,
      createdAt: now,
      updatedAt: now
    };

    set((state) => {
      const newTasks = [newTask, ...state.workspaceTasks];
      safeSetItem('ejec_workspace_tasks', JSON.stringify(newTasks));
      return { workspaceTasks: newTasks };
    });

    const userId = get().user?.id;
    if (userId) {
      void upsertTaskInSupabase(userId, newTask);
    }
    return id;
  },

  toggleWorkspaceTask: (id) => {
    let updatedTask: WorkspaceTask | null = null;
    set((state) => {
      const newTasks = state.workspaceTasks.map(t => {
        if (t.id !== id) return t;
        updatedTask = { ...t, completed: !t.completed, updatedAt: Date.now() };
        return updatedTask;
      });
      safeSetItem('ejec_workspace_tasks', JSON.stringify(newTasks));
      return { workspaceTasks: newTasks };
    });

    const userId = get().user?.id;
    if (userId && updatedTask) {
      void upsertTaskInSupabase(userId, updatedTask);
    }
  },

  updateWorkspaceTask: (id, updates) => {
    let updatedTask: WorkspaceTask | null = null;
    set((state) => {
      const newTasks = state.workspaceTasks.map(t => {
        if (t.id !== id) return t;
        updatedTask = { ...t, ...updates, updatedAt: Date.now() };
        return updatedTask;
      });
      safeSetItem('ejec_workspace_tasks', JSON.stringify(newTasks));
      return { workspaceTasks: newTasks };
    });

    const userId = get().user?.id;
    if (userId && updatedTask) {
      void upsertTaskInSupabase(userId, updatedTask);
    }
  },

  deleteWorkspaceTask: (id) => {
    set((state) => {
      const newTasks = state.workspaceTasks.filter(t => t.id !== id);
      safeSetItem('ejec_workspace_tasks', JSON.stringify(newTasks));
      return { workspaceTasks: newTasks };
    });

    const userId = get().user?.id;
    if (userId) {
      void deleteTasksInSupabase(userId, [id]);
    }
  },

  clearCompletedWorkspaceTasks: () => {
    const completedIds = get().workspaceTasks.filter(t => t.completed).map(t => t.id);
    if (completedIds.length === 0) return;

    set((state) => {
      const newTasks = state.workspaceTasks.filter(t => !t.completed);
      safeSetItem('ejec_workspace_tasks', JSON.stringify(newTasks));
      return { workspaceTasks: newTasks };
    });

    const userId = get().user?.id;
    if (userId) {
      void deleteTasksInSupabase(userId, completedIds);
    }
  },

  // Calendar Actions
  addCalendarEvent: (title, date, options = {}) => {
    const cleanTitle = title.trim();
    if (!cleanTitle || !date) return '';
    const id = 'ev-' + Date.now().toString() + Math.random().toString(36).substring(2, 6);
    const now = Date.now();
    const newEvent: CalendarEvent = {
      id,
      projectId: get().activeProjectId,
      title: cleanTitle,
      date,
      time: options.time?.trim() || undefined,
      color: options.color || 'indigo',
      notes: options.notes?.trim() || undefined,
      contactId: options.contactId ?? null,
      folderId: options.folderId ?? null,
      createdAt: now,
      updatedAt: now
    };

    set((state) => {
      const next = [...state.workspaceCalendarEvents, newEvent];
      safeSetItem('ejec_workspace_calendar_events', JSON.stringify(next));
      return { workspaceCalendarEvents: next };
    });

    const userId = get().user?.id;
    if (userId) {
      void upsertCalendarEventInSupabase(userId, newEvent);
    }
    return id;
  },

  updateCalendarEvent: (id, updates) => {
    let updatedRef: CalendarEvent | null = null;
    set((state) => {
      const next = state.workspaceCalendarEvents.map(ev => {
        if (ev.id !== id) return ev;
        updatedRef = { ...ev, ...updates, updatedAt: Date.now() };
        return updatedRef;
      });
      safeSetItem('ejec_workspace_calendar_events', JSON.stringify(next));
      return { workspaceCalendarEvents: next };
    });

    const userId = get().user?.id;
    if (userId && updatedRef) {
      void upsertCalendarEventInSupabase(userId, updatedRef);
    }
  },

  deleteCalendarEvent: (id) => {
    set((state) => {
      const next = state.workspaceCalendarEvents.filter(ev => ev.id !== id);
      safeSetItem('ejec_workspace_calendar_events', JSON.stringify(next));
      return { workspaceCalendarEvents: next };
    });

    const userId = get().user?.id;
    if (userId) {
      void deleteCalendarEventInSupabase(userId, id);
    }
  },

  // CRM Actions
  addCRMContact: (data) => {
    const id = 'crm-' + Date.now().toString() + Math.random().toString(36).substring(2, 6);
    const now = Date.now();
    const newContact: CRMContact = {
      id,
      projectId: get().activeProjectId,
      name: data.name.trim(),
      company: data.company?.trim() || undefined,
      phone: data.phone?.trim() || undefined,
      email: data.email?.trim() || undefined,
      status: data.status || get().workspaceCRMConfig.statuses[0] || 'Lead',
      lastContactDate: data.lastContactDate ?? null,
      nextFollowUpDate: data.nextFollowUpDate ?? null,
      notes: data.notes?.trim() || undefined,
      customValues: data.customValues || {},
      createdAt: now,
      updatedAt: now
    };

    set((state) => {
      const next = [newContact, ...state.workspaceCRMContacts];
      safeSetItem('ejec_workspace_crm_contacts', JSON.stringify(next));
      return { workspaceCRMContacts: next };
    });

    const userId = get().user?.id;
    if (userId) {
      void upsertCRMContactInSupabase(userId, newContact);
    }
    return id;
  },

  updateCRMContact: (id, updates) => {
    let updatedRef: CRMContact | null = null;
    set((state) => {
      const next = state.workspaceCRMContacts.map(c => {
        if (c.id !== id) return c;
        updatedRef = { ...c, ...updates, updatedAt: Date.now() };
        return updatedRef;
      });
      safeSetItem('ejec_workspace_crm_contacts', JSON.stringify(next));
      return { workspaceCRMContacts: next };
    });

    const userId = get().user?.id;
    if (userId && updatedRef) {
      void upsertCRMContactInSupabase(userId, updatedRef);
    }
  },

  deleteCRMContact: (id) => {
    set((state) => {
      const next = state.workspaceCRMContacts.filter(c => c.id !== id);
      safeSetItem('ejec_workspace_crm_contacts', JSON.stringify(next));
      return { workspaceCRMContacts: next };
    });

    const userId = get().user?.id;
    if (userId) {
      void deleteCRMContactInSupabase(userId, id);
    }
  },

  logCRMContactToday: (id) => {
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    get().updateCRMContact(id, { lastContactDate: todayIso });
  },

  updateCRMConfig: (config) => {
    let updatedProject: OfiProject | null = null;
    set((state) => {
      const nextProjects = state.projects.map(p => {
        if (p.id !== state.activeProjectId) return p;
        updatedProject = { ...p, crmConfig: config, updatedAt: Date.now() };
        return updatedProject;
      });
      safeSetItem('ejec_workspace_crm_config', JSON.stringify(config));
      safeSetItem('ejec_workspace_projects', JSON.stringify(nextProjects));
      return { workspaceCRMConfig: config, projects: nextProjects };
    });

    const userId = get().user?.id;
    if (userId) {
      void upsertCRMConfigInSupabase(userId, config);
      if (updatedProject) void upsertProjectInSupabase(userId, updatedProject);
    }
  },

  updateWorkspaceSettings: (updates) => {
    let nextSettings: WorkspaceSettings | null = null;
    let updatedProject: OfiProject | null = null;
    set((state) => {
      nextSettings = { ...state.workspaceSettings, ...updates };
      const nextProjects = state.projects.map(p => {
        if (p.id !== state.activeProjectId) return p;
        updatedProject = { ...p, settings: nextSettings!, updatedAt: Date.now() };
        return updatedProject;
      });
      safeSetItem('ejec_workspace_settings', JSON.stringify(nextSettings));
      safeSetItem('ejec_workspace_projects', JSON.stringify(nextProjects));
      return { workspaceSettings: nextSettings, projects: nextProjects };
    });

    const userId = get().user?.id;
    if (userId && nextSettings) {
      void upsertWorkspaceSettingsInSupabase(userId, nextSettings);
      if (updatedProject) void upsertProjectInSupabase(userId, updatedProject);
    }
  },

  applyWorkspaceBlueprint: (blueprint, mode = 'merge') => {
    const state = get();
    const activePid = state.activeProjectId;
    const isInProject = (item: { projectId?: string }) => (item.projectId || 'default') === activePid;
    const now = Date.now();
    const today = new Date();
    const isoFromOffset = (days: number) => {
      const d = new Date(today);
      d.setDate(d.getDate() + days);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    // 1. Folders (only touch active project!)
    const otherProjectFolders = state.workspaceFolders.filter(f => !isInProject(f));
    const currentProjectFolders: WorkspaceFolder[] = mode === 'replace' ? [] : state.workspaceFolders.filter(isInProject);
    const folderIdByKey = new Map<string, string>();
    const rootFolderIdByName = new Map<string, string>();

    currentProjectFolders.forEach(f => {
      const key = `${f.parentId || 'root'}::${f.name.toLowerCase()}`;
      folderIdByKey.set(key, f.id);
      if (!f.parentId) rootFolderIdByName.set(f.name.toLowerCase(), f.id);
    });

    const createdFolders: WorkspaceFolder[] = [];
    const rootSpecs = blueprint.folders.filter(f => !f.parentName);
    const childSpecs = blueprint.folders.filter(f => !!f.parentName);

    rootSpecs.forEach(spec => {
      const key = `root::${spec.name.toLowerCase()}`;
      if (!folderIdByKey.has(key)) {
        const id = 'folder-' + now.toString() + Math.random().toString(36).substring(2, 6);
        const folder: WorkspaceFolder = {
          id,
          projectId: activePid,
          name: spec.name,
          icon: spec.icon || '📁',
          parentId: null,
          createdAt: now,
          updatedAt: now
        };
        currentProjectFolders.push(folder);
        createdFolders.push(folder);
        folderIdByKey.set(key, id);
        rootFolderIdByName.set(spec.name.toLowerCase(), id);
      }
    });

    childSpecs.forEach(spec => {
      const parentId = spec.parentName ? (rootFolderIdByName.get(spec.parentName.toLowerCase()) || null) : null;
      const key = `${parentId || 'root'}::${spec.name.toLowerCase()}`;
      if (!folderIdByKey.has(key)) {
        const id = 'folder-' + now.toString() + Math.random().toString(36).substring(2, 6);
        const folder: WorkspaceFolder = {
          id,
          projectId: activePid,
          name: spec.name,
          icon: spec.icon || '📂',
          parentId,
          createdAt: now,
          updatedAt: now
        };
        currentProjectFolders.push(folder);
        createdFolders.push(folder);
        folderIdByKey.set(key, id);
      }
    });
    const baseFolders = [...otherProjectFolders, ...currentProjectFolders];

    // 2. Starter Docs (scoped to active project)
    const otherProjectDocs = state.workspaceDocs.filter(d => !isInProject(d));
    const currentProjectDocs: WorkspaceDocument[] = mode === 'replace' ? [] : state.workspaceDocs.filter(isInProject);
    const existingDocTitles = new Set(currentProjectDocs.map(d => d.title.toLowerCase()));
    const createdDocs: WorkspaceDocument[] = [];

    blueprint.starterDocs.forEach(spec => {
      if (existingDocTitles.has(spec.title.toLowerCase())) return;
      const folderId = spec.folderName ? (rootFolderIdByName.get(spec.folderName.toLowerCase()) || null) : null;
      const tpl = spec.templateId ? WORKSPACE_TEMPLATES.find(t => t.id === spec.templateId) : undefined;
      const blocks: DocBlock[] = tpl
        ? tpl.blocks.map(b => ({ ...b, id: 'b-' + Math.random().toString(36).substring(2, 9) }))
        : [
            { id: 'b-' + Math.random().toString(36).substring(2, 9), type: 'heading_1', content: spec.title },
            { id: 'b-' + Math.random().toString(36).substring(2, 9), type: 'paragraph', content: spec.introText || '' }
          ];
      const doc: WorkspaceDocument = {
        id: 'doc-' + now.toString() + Math.random().toString(36).substring(2, 6),
        projectId: activePid,
        title: spec.title,
        icon: spec.icon || tpl?.icon || '📄',
        coverImage: tpl?.coverImage,
        folderId,
        isFavorite: false,
        isArchived: false,
        blocks,
        rawTextPreview: blocks.map(b => b.content).filter(Boolean).join(' ').substring(0, 250),
        tags: [blueprint.profileLabel],
        createdAt: now,
        updatedAt: now,
        lastViewedAt: now
      };
      currentProjectDocs.unshift(doc);
      createdDocs.push(doc);
      existingDocTitles.add(spec.title.toLowerCase());
    });
    const baseDocs = [...currentProjectDocs, ...otherProjectDocs];

    // 3. Starter Tasks (scoped to active project)
    const otherProjectTasks = state.workspaceTasks.filter(t => !isInProject(t));
    const currentProjectTasks: WorkspaceTask[] = mode === 'replace' ? [] : state.workspaceTasks.filter(isInProject);
    const existingTaskTitles = new Set(currentProjectTasks.map(t => t.title.toLowerCase()));
    const createdTasks: WorkspaceTask[] = [];

    blueprint.starterTasks.forEach(spec => {
      if (existingTaskTitles.has(spec.title.toLowerCase())) return;
      const folderId = spec.folderName ? (rootFolderIdByName.get(spec.folderName.toLowerCase()) || null) : null;
      const task: WorkspaceTask = {
        id: 'wtask-' + now.toString() + Math.random().toString(36).substring(2, 6),
        projectId: activePid,
        title: spec.title,
        completed: false,
        priority: spec.priority || 'medium',
        dueDate: typeof spec.dueInDays === 'number' ? isoFromOffset(spec.dueInDays) : null,
        folderId,
        createdAt: now,
        updatedAt: now
      };
      currentProjectTasks.unshift(task);
      createdTasks.push(task);
      existingTaskTitles.add(spec.title.toLowerCase());
    });
    const baseTasks = [...currentProjectTasks, ...otherProjectTasks];

    // 4. CRM Config (merge or replace for active project)
    const nextCRMConfig: CRMConfig = mode === 'replace'
      ? {
          statuses: [...blueprint.crmConfig.statuses],
          customFields: blueprint.crmConfig.customFields.map((f, i) => ({
            ...f,
            id: `cf-${now.toString(36)}-${i}`
          }))
        }
      : {
          statuses: Array.from(new Set([...state.workspaceCRMConfig.statuses, ...blueprint.crmConfig.statuses])),
          customFields: [
            ...state.workspaceCRMConfig.customFields,
            ...blueprint.crmConfig.customFields
              .filter(nf => !state.workspaceCRMConfig.customFields.some(ef => ef.label.toLowerCase() === nf.label.toLowerCase()))
              .map((f, i) => ({ ...f, id: `cf-${now.toString(36)}-${i}` }))
          ]
        };

    // 5. Workspace Settings & Optional Sectors
    const nextSettings: WorkspaceSettings = {
      profileType: blueprint.profileType,
      profileLabel: blueprint.profileLabel,
      enabledTools: blueprint.enabledTools,
      showOperationMode: blueprint.showOperationMode,
      crmEntityLabel: blueprint.crmEntityLabel
    };

    const nextSectors = blueprint.sectors && blueprint.sectors.length > 0
      ? (mode === 'replace' ? [...blueprint.sectors] : Array.from(new Set([...state.sectors, ...blueprint.sectors])))
      : state.sectors;

    let updatedProject: OfiProject | null = null;
    const nextProjects = state.projects.map(p => {
      if (p.id !== activePid) return p;
      updatedProject = {
        ...p,
        settings: nextSettings,
        crmConfig: nextCRMConfig,
        sectors: nextSectors,
        updatedAt: now
      };
      return updatedProject;
    });

    const nextActiveDocId = createdDocs[0]?.id || currentProjectDocs[0]?.id || null;

    safeSetItem('ejec_workspace_folders', JSON.stringify(baseFolders));
    safeSetItem('ejec_workspace_docs', JSON.stringify(baseDocs));
    safeSetItem('ejec_workspace_tasks', JSON.stringify(baseTasks));
    safeSetItem('ejec_workspace_crm_config', JSON.stringify(nextCRMConfig));
    safeSetItem('ejec_workspace_settings', JSON.stringify(nextSettings));
    safeSetItem('ejec_workspace_projects', JSON.stringify(nextProjects));
    safeSetItem('ejec_sectors', JSON.stringify(nextSectors));
    if (nextActiveDocId) safeSetItem('ejec_active_doc_id', nextActiveDocId);

    set({
      projects: nextProjects,
      workspaceFolders: baseFolders,
      workspaceDocs: baseDocs,
      workspaceTasks: baseTasks,
      workspaceCRMConfig: nextCRMConfig,
      workspaceSettings: nextSettings,
      sectors: nextSectors,
      activeDocId: nextActiveDocId,
      activeWorkspaceView: 'workspace',
      activeWorkspaceSection: nextSettings.enabledTools.includes('today') ? 'today' : 'documents'
    });

    const userId = get().user?.id;
    if (userId) {
      void upsertFoldersBatchInSupabase(userId, createdFolders);
      void upsertDocumentsBatchInSupabase(userId, createdDocs);
      void upsertTasksBatchInSupabase(userId, createdTasks);
      void upsertCRMConfigInSupabase(userId, nextCRMConfig);
      void upsertWorkspaceSettingsInSupabase(userId, nextSettings);
      if (updatedProject) void upsertProjectInSupabase(userId, updatedProject);
    }
  },

  // Multi-Project / Office Switcher Actions
  setActiveProject: (projectId) => {
    const state = get();
    const target = state.projects.find(p => p.id === projectId);
    if (!target) return;

    const projectDocs = state.workspaceDocs.filter(d => (d.projectId || 'default') === projectId && !d.isArchived);
    const projectThreads = state.chatThreads.filter(t => (t.projectId || 'default') === projectId);
    const nextDocId = projectDocs[0]?.id || null;
    const nextThreadId = projectThreads[0]?.id || null;

    safeSetItem('ejec_active_project_id', projectId);
    safeSetItem('ejec_workspace_settings', JSON.stringify(target.settings));
    safeSetItem('ejec_workspace_crm_config', JSON.stringify(target.crmConfig));
    safeSetItem('ejec_sectors', JSON.stringify(target.sectors));
    if (nextDocId) safeSetItem('ejec_active_doc_id', nextDocId);
    else safeRemoveItem('ejec_active_doc_id');
    if (nextThreadId) safeSetItem('ejec_active_thread_id', nextThreadId);
    else safeRemoveItem('ejec_active_thread_id');

    set({
      activeProjectId: projectId,
      workspaceSettings: target.settings,
      workspaceCRMConfig: target.crmConfig,
      sectors: target.sectors,
      activeDocId: nextDocId,
      activeThreadId: nextThreadId,
      activeSector: null,
      activeFolderId: null,
      workspaceSearchQuery: ''
    });
  },

  createProject: (name, icon = '🚀', blueprint) => {
    const cleanName = name.trim();
    if (!cleanName) return '';
    const now = Date.now();
    const id = 'proj-' + now.toString(36) + Math.random().toString(36).substring(2, 5);

    const newProject: OfiProject = {
      id,
      name: cleanName,
      icon,
      settings: blueprint
        ? {
            profileType: blueprint.profileType,
            profileLabel: blueprint.profileLabel,
            enabledTools: blueprint.enabledTools,
            showOperationMode: blueprint.showOperationMode,
            crmEntityLabel: blueprint.crmEntityLabel
          }
        : { ...DEFAULT_WORKSPACE_SETTINGS, profileLabel: cleanName },
      crmConfig: blueprint
        ? {
            statuses: [...blueprint.crmConfig.statuses],
            customFields: blueprint.crmConfig.customFields.map((f, i) => ({
              ...f,
              id: `cf-${now.toString(36)}-${i}`
            }))
          }
        : defaultCRMConfig,
      sectors: blueprint?.sectors && blueprint.sectors.length > 0
        ? [...blueprint.sectors]
        : ['Estrategia', 'Marketing', 'Ventas', 'Operaciones', 'Finanzas'],
      createdAt: now,
      updatedAt: now
    };

    set((state) => {
      const nextProjects = [...state.projects, newProject];
      safeSetItem('ejec_workspace_projects', JSON.stringify(nextProjects));
      safeSetItem('ejec_active_project_id', id);
      safeSetItem('ejec_workspace_settings', JSON.stringify(newProject.settings));
      safeSetItem('ejec_workspace_crm_config', JSON.stringify(newProject.crmConfig));
      safeSetItem('ejec_sectors', JSON.stringify(newProject.sectors));
      return {
        projects: nextProjects,
        activeProjectId: id,
        workspaceSettings: newProject.settings,
        workspaceCRMConfig: newProject.crmConfig,
        sectors: newProject.sectors,
        activeDocId: null,
        activeThreadId: null,
        activeSector: null,
        activeFolderId: null,
        workspaceSearchQuery: '',
        activeWorkspaceView: 'workspace',
        activeWorkspaceSection: 'documents'
      };
    });

    const userId = get().user?.id;
    if (userId) {
      void upsertProjectInSupabase(userId, newProject);
    }

    if (blueprint) {
      get().applyWorkspaceBlueprint(blueprint, 'replace');
    } else {
      // Crear una página inicial limpia dentro del nuevo proyecto
      get().createDocument(
        `Inicio — ${cleanName}`,
        null,
        [
          { id: 'b-' + now, type: 'heading_1', content: cleanName },
          { id: 'b-' + (now + 1), type: 'paragraph', content: 'Espacio principal de este proyecto. Escribe "/" para añadir bloques o crea carpetas en el menú lateral.' }
        ],
        icon
      );
    }

    return id;
  },

  renameProject: (projectId, name, icon) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    let updatedProject: OfiProject | null = null;
    set((state) => {
      const nextProjects = state.projects.map(p => {
        if (p.id !== projectId) return p;
        updatedProject = {
          ...p,
          name: cleanName,
          icon: icon || p.icon,
          updatedAt: Date.now()
        };
        return updatedProject;
      });
      safeSetItem('ejec_workspace_projects', JSON.stringify(nextProjects));
      return { projects: nextProjects };
    });

    const userId = get().user?.id;
    if (userId && updatedProject) {
      void upsertProjectInSupabase(userId, updatedProject);
    }
  },

  deleteProject: (projectId) => {
    const state = get();
    if (state.projects.length <= 1) return;

    const remainingProjects = state.projects.filter(p => p.id !== projectId);
    const nextFolders = state.workspaceFolders.filter(f => (f.projectId || 'default') !== projectId);
    const nextDocs = state.workspaceDocs.filter(d => (d.projectId || 'default') !== projectId);
    const nextTasks = state.workspaceTasks.filter(t => (t.projectId || 'default') !== projectId);
    const nextEvents = state.workspaceCalendarEvents.filter(e => (e.projectId || 'default') !== projectId);
    const nextContacts = state.workspaceCRMContacts.filter(c => (c.projectId || 'default') !== projectId);
    const nextThreads = state.chatThreads.filter(t => (t.projectId || 'default') !== projectId);

    safeSetItem('ejec_workspace_projects', JSON.stringify(remainingProjects));
    safeSetItem('ejec_workspace_folders', JSON.stringify(nextFolders));
    safeSetItem('ejec_workspace_docs', JSON.stringify(nextDocs));
    safeSetItem('ejec_workspace_tasks', JSON.stringify(nextTasks));
    safeSetItem('ejec_workspace_calendar_events', JSON.stringify(nextEvents));
    safeSetItem('ejec_workspace_crm_contacts', JSON.stringify(nextContacts));
    safeSetItem('ejec_chat_threads', JSON.stringify(nextThreads));

    set({
      projects: remainingProjects,
      workspaceFolders: nextFolders,
      workspaceDocs: nextDocs,
      workspaceTasks: nextTasks,
      workspaceCalendarEvents: nextEvents,
      workspaceCRMContacts: nextContacts,
      chatThreads: nextThreads
    });

    if (state.activeProjectId === projectId) {
      get().setActiveProject(remainingProjects[0].id);
    }

    const userId = get().user?.id;
    if (userId) {
      void deleteProjectInSupabase(userId, projectId);
    }
  }
}));
