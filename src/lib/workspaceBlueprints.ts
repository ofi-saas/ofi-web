import type { CRMFieldDefinition, TaskPriority } from '../store/useStore';

export type WorkspaceProfileType = 'freelancer' | 'business' | 'holding' | 'agency' | 'custom';
export type WorkspaceToolId = 'today' | 'tasks' | 'calendar' | 'crm';

export interface WorkspaceSettings {
  profileType: WorkspaceProfileType;
  profileLabel: string;
  enabledTools: WorkspaceToolId[];
  showOperationMode: boolean;
  crmEntityLabel: string;
}

export interface BlueprintFolderSpec {
  name: string;
  icon: string;
  parentName?: string;
}

export interface BlueprintDocSpec {
  title: string;
  icon: string;
  folderName?: string;
  templateId?: string;
  introText?: string;
}

export interface BlueprintTaskSpec {
  title: string;
  priority: TaskPriority;
  folderName?: string;
  dueInDays?: number;
}

export interface WorkspaceBlueprint {
  profileType: WorkspaceProfileType;
  profileLabel: string;
  description: string;
  icon: string;
  enabledTools: WorkspaceToolId[];
  showOperationMode: boolean;
  crmEntityLabel: string;
  folders: BlueprintFolderSpec[];
  starterDocs: BlueprintDocSpec[];
  starterTasks: BlueprintTaskSpec[];
  crmConfig: {
    statuses: string[];
    customFields: Omit<CRMFieldDefinition, 'id'>[];
  };
  sectors?: string[];
}

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  profileType: 'business',
  profileLabel: 'Oficina Virtual',
  enabledTools: ['today', 'tasks', 'calendar', 'crm'],
  showOperationMode: true,
  crmEntityLabel: 'Contactos'
};

export const PRESET_BLUEPRINTS: Record<Exclude<WorkspaceProfileType, 'custom'>, WorkspaceBlueprint> = {
  freelancer: {
    profileType: 'freelancer',
    profileLabel: 'Independiente / Freelancer',
    description: 'Ideal si trabajas por tu cuenta: clientes, proyectos, agenda y recordatorios sin burocracia.',
    icon: '💻',
    enabledTools: ['today', 'tasks', 'calendar', 'crm'],
    showOperationMode: true,
    crmEntityLabel: 'Clientes',
    folders: [
      { name: 'Clientes', icon: '🤝' },
      { name: 'Proyectos Activos', icon: '🚀' },
      { name: 'Presupuestos & Cobros', icon: '💰' }
    ],
    starterDocs: [
      {
        title: 'Tarifario y Servicios',
        icon: '💼',
        folderName: 'Presupuestos & Cobros',
        templateId: 'commercial-proposal'
      }
    ],
    starterTasks: [
      { title: 'Cargar tus 3 clientes o prospectos principales en el CRM', priority: 'high', folderName: 'Clientes', dueInDays: 0 },
      { title: 'Definir entregables de esta semana en el Calendario', priority: 'medium', folderName: 'Proyectos Activos', dueInDays: 1 }
    ],
    crmConfig: {
      statuses: ['Prospecto', 'Presupuesto enviado', 'Proyecto activo', 'Cobro pendiente', 'Finalizado'],
      customFields: [
        { label: 'Servicio', type: 'text', showInTable: true },
        { label: 'Presupuesto', type: 'number', showInTable: true },
        { label: 'Web / Instagram', type: 'url', showInTable: false }
      ]
    },
    sectors: ['Clientes', 'Proyectos', 'Marketing', 'Finanzas']
  },

  business: {
    profileType: 'business',
    profileLabel: 'Negocio / PyME',
    description: 'Para ordenar un negocio en marcha: estrategia, marketing, operaciones, procesos y clientes.',
    icon: '🏪',
    enabledTools: ['today', 'tasks', 'calendar', 'crm'],
    showOperationMode: true,
    crmEntityLabel: 'Comercios / Clientes',
    folders: [
      { name: 'Estrategia & Metas', icon: '🎯' },
      { name: 'Marketing & Ventas', icon: '📣' },
      { name: 'Operaciones & SOPs', icon: '⚙️' }
    ],
    starterDocs: [
      {
        title: 'Plan Estratégico y OKRs',
        icon: '🎯',
        folderName: 'Estrategia & Metas',
        templateId: 'strategy-okrs'
      },
      {
        title: 'Procedimiento Operativo Base',
        icon: '⚙️',
        folderName: 'Operaciones & SOPs',
        templateId: 'standard-sop'
      }
    ],
    starterTasks: [
      { title: 'Revisar metas del mes y métricas principales', priority: 'high', folderName: 'Estrategia & Metas', dueInDays: 0 },
      { title: 'Cargar clientes o comercios clave en el CRM', priority: 'medium', folderName: 'Marketing & Ventas', dueInDays: 2 }
    ],
    crmConfig: {
      statuses: ['Lead', 'Contactado', 'En negociación', 'Activo', 'Pausado'],
      customFields: [
        { label: 'Ciudad / Zona', type: 'text', showInTable: true },
        { label: 'Rubro', type: 'text', showInTable: true },
        { label: 'Canal / Origen', type: 'text', showInTable: false }
      ]
    },
    sectors: ['Estrategia', 'Marketing', 'Ventas', 'Operaciones', 'Tecnología', 'Finanzas']
  },

  holding: {
    profileType: 'holding',
    profileLabel: 'Holding / Multi-proyecto',
    description: 'Para quienes dirigen varios negocios o proyectos a la vez: carpetas separadas con subcarpetas y CRM multi-proyecto.',
    icon: '🏢',
    enabledTools: ['today', 'tasks', 'calendar', 'crm'],
    showOperationMode: true,
    crmEntityLabel: 'Contactos & Alianzas',
    folders: [
      { name: 'Holding & Dirección', icon: '🏛️' },
      { name: 'Proyecto 1', icon: '🚀' },
      { name: 'Estrategia', icon: '🎯', parentName: 'Proyecto 1' },
      { name: 'Operaciones', icon: '⚙️', parentName: 'Proyecto 1' },
      { name: 'Proyecto 2', icon: '🧩' },
      { name: 'Estrategia', icon: '🎯', parentName: 'Proyecto 2' },
      { name: 'Operaciones', icon: '⚙️', parentName: 'Proyecto 2' }
    ],
    starterDocs: [
      {
        title: 'Tablero Maestro del Holding',
        icon: '🏛️',
        folderName: 'Holding & Dirección',
        templateId: 'strategy-okrs'
      }
    ],
    starterTasks: [
      { title: 'Definir prioridad semanal para cada proyecto del holding', priority: 'high', folderName: 'Holding & Dirección', dueInDays: 0 },
      { title: 'Agendar reunión de seguimiento de proyectos en el Calendario', priority: 'medium', folderName: 'Holding & Dirección', dueInDays: 2 }
    ],
    crmConfig: {
      statuses: ['Contacto', 'En charla', 'Alianza / Activo', 'Inversor / Socio', 'En pausa'],
      customFields: [
        { label: 'Proyecto / Empresa', type: 'text', showInTable: true },
        { label: 'Rol', type: 'text', showInTable: true },
        { label: 'LinkedIn / Web', type: 'url', showInTable: false }
      ]
    },
    sectors: ['Dirección', 'Proyecto 1', 'Proyecto 2', 'Finanzas']
  },

  agency: {
    profileType: 'agency',
    profileLabel: 'Agencia / Creador',
    description: 'Organiza marcas, clientes, calendario de entregas/contenido y seguimiento comercial.',
    icon: '🎨',
    enabledTools: ['today', 'tasks', 'calendar', 'crm'],
    showOperationMode: true,
    crmEntityLabel: 'Marcas & Clientes',
    folders: [
      { name: 'Clientes & Cuentas', icon: '🤝' },
      { name: 'Contenido & Campañas', icon: '🎬' },
      { name: 'Procesos & Entregables', icon: '📋' }
    ],
    starterDocs: [
      {
        title: 'Brief de Campaña',
        icon: '🚀',
        folderName: 'Contenido & Campañas',
        templateId: 'marketing-brief'
      }
    ],
    starterTasks: [
      { title: 'Cargar cuentas activas y próximas entregas en el Calendario', priority: 'high', folderName: 'Clientes & Cuentas', dueInDays: 0 },
      { title: 'Registrar seguimiento de propuestas pendientes en el CRM', priority: 'medium', folderName: 'Clientes & Cuentas', dueInDays: 1 }
    ],
    crmConfig: {
      statuses: ['Lead', 'Brief recibido', 'Propuesta', 'Cliente activo', 'Finalizado'],
      customFields: [
        { label: 'Fee mensual', type: 'number', showInTable: true },
        { label: 'Red / Canal', type: 'text', showInTable: true },
        { label: 'Carpeta Drive / Web', type: 'url', showInTable: false }
      ]
    },
    sectors: ['Cuentas', 'Contenido', 'Ventas', 'Finanzas']
  }
};

/**
 * Construye un Blueprint de Holding adaptado a los nombres exactos de proyectos/empresas del usuario (0 tokens).
 */
export function buildHoldingBlueprint(projectNames: string[]): WorkspaceBlueprint {
  const cleanNames = projectNames.map(n => n.trim()).filter(Boolean);
  if (cleanNames.length === 0) return PRESET_BLUEPRINTS.holding;

  const folders: BlueprintFolderSpec[] = [
    { name: 'Holding & Dirección', icon: '🏛️' }
  ];

  const icons = ['🚀', '🧩', '⚡', '🌱', '💎', '🏗️'];
  cleanNames.forEach((name, i) => {
    folders.push({ name, icon: icons[i % icons.length] });
    folders.push({ name: 'Estrategia', icon: '🎯', parentName: name });
    folders.push({ name: 'Operación', icon: '⚙️', parentName: name });
  });

  return {
    ...PRESET_BLUEPRINTS.holding,
    folders,
    starterDocs: [
      {
        title: 'Tablero Maestro del Holding',
        icon: '🏛️',
        folderName: 'Holding & Dirección',
        templateId: 'strategy-okrs'
      },
      ...cleanNames.slice(0, 3).map((name, i) => ({
        title: `Hoja de ruta — ${name}`,
        icon: icons[i % icons.length],
        folderName: name,
        introText: `Espacio central de ${name}. Usa "/" para añadir objetivos, métricas, notas o tareas.`
      }))
    ],
    starterTasks: cleanNames.map((name, idx) => ({
      title: `Definir foco prioritario de esta semana para ${name}`,
      priority: idx === 0 ? 'high' : 'medium',
      folderName: name,
      dueInDays: idx === 0 ? 0 : 1
    })),
    sectors: ['Dirección', ...cleanNames, 'Finanzas']
  };
}
