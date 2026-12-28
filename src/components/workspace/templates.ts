import type { DocBlock } from '../../store/useStore';

export interface DocumentTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  coverImage?: string;
  blocks: DocBlock[];
}

export const WORKSPACE_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'strategy-okrs',
    name: 'Plan Estratégico y OKRs',
    description: 'Objetivos trimestrales, metas numéricas e iniciativas de alto impacto.',
    icon: '🎯',
    coverImage: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
    blocks: [
      { id: 't1-1', type: 'heading_1', content: 'Plan Estratégico y OKRs — Q1' },
      { id: 't1-2', type: 'callout', content: 'Visión Central: Acelerar el crecimiento del negocio enfocándonos en retención de clientes y expansión geográfica ordenada.', properties: { icon: '🎯' } },
      { id: 't1-3', type: 'heading_2', content: 'Objetivo 1: Duplicar volumen mensual' },
      { id: 't1-4', type: 'paragraph', content: 'Consolidar la plaza principal y activar los primeros comercios en nuevas plazas operativas.' },
      { id: 't1-5', type: 'todo', content: 'KR1: Alcanzar 2.000 pedidos mensuales recurrentes', checked: false },
      { id: 't1-6', type: 'todo', content: 'KR2: Adherir 15 comercios ancla con catálogo activo', checked: false },
      { id: 't1-7', type: 'todo', content: 'KR3: Mantener tasa de recompra superior al 35%', checked: false },
      { id: 't1-8', type: 'heading_2', content: 'Iniciativas y Tareas Accionables' },
      { id: 't1-9', type: 'bullet_list', content: 'Reunión semanal de métricas con el equipo operativo' },
      { id: 't1-10', type: 'bullet_list', content: 'Optimización de tiempos de entrega en horas pico' },
      { id: 't1-11', type: 'divider', content: '' },
      { id: 't1-12', type: 'quote', content: '“Lo que no se mide, no se puede mejorar.”' }
    ]
  },
  {
    id: 'marketing-brief',
    name: 'Brief de Campaña de Marketing',
    description: 'Estructura para lanzar campañas en redes, promociones o aperturas de plazas.',
    icon: '🚀',
    coverImage: 'linear-gradient(135deg, #4338ca 0%, #6366f1 100%)',
    blocks: [
      { id: 't2-1', type: 'heading_1', content: 'Brief de Campaña: Lanzamiento y Fidelización' },
      { id: 't2-2', type: 'callout', content: 'Objetivo de la campaña: Generar awareness en la comunidad local y acelerar la primera compra con un cupón bienvenida.', properties: { icon: '📢' } },
      { id: 't2-3', type: 'heading_2', content: '1. Público Objetivo y Plaza' },
      { id: 't2-4', type: 'paragraph', content: 'Jóvenes y familias de 20 a 45 años en la zona céntrica que priorizan conveniencia y rapidez.' },
      { id: 't2-5', type: 'heading_2', content: '2. Mensaje Central y Propuesta de Valor' },
      { id: 't2-6', type: 'quote', content: '“Tus comercios favoritos de la ciudad directo a tu puerta en minutos.”' },
      { id: 't2-7', type: 'heading_2', content: '3. Checklist de Ejecución' },
      { id: 't2-8', type: 'todo', content: 'Diseñar flyers para comercios adheridos con código QR de descarga', checked: false },
      { id: 't2-9', type: 'todo', content: 'Configurar cupón de bienvenida ($1.000 OFF en primer pedido)', checked: false },
      { id: 't2-10', type: 'todo', content: 'Programar pauta en Instagram/Facebook segmentada por código postal', checked: false },
      { id: 't2-11', type: 'todo', content: 'Monitorear métricas de CAC y costo por pedido diario', checked: false }
    ]
  },
  {
    id: 'standard-sop',
    name: 'Procedimiento Operativo (SOP)',
    description: 'Guía paso a paso para estandarizar procesos y delegar tareas.',
    icon: '⚙️',
    coverImage: 'linear-gradient(135deg, #0f172a 0%, #334155 100%)',
    blocks: [
      { id: 't3-1', type: 'heading_1', content: 'SOP: Onboarding y Alta de Comercios' },
      { id: 't3-2', type: 'callout', content: 'Responsable: Operaciones & Ventas. Frecuencia: Cada vez que un comercio firma adhesión.', properties: { icon: '📋' } },
      { id: 't3-3', type: 'heading_2', content: 'Paso 1: Recopilación de Información' },
      { id: 't3-4', type: 'numbered_list', content: 'Solicitar lista de precios o menú actualizado en formato digital' },
      { id: 't3-5', type: 'numbered_list', content: 'Obtener datos fiscales y CBU para liquidaciones de ventas' },
      { id: 't3-6', type: 'numbered_list', content: 'Registrar horarios de apertura y tiempos estimados de despacho' },
      { id: 't3-7', type: 'heading_2', content: 'Paso 2: Carga en la Plataforma' },
      { id: 't3-8', type: 'todo', content: 'Crear perfil en el panel y cargar logo con fondo transparente', checked: false },
      { id: 't3-9', type: 'todo', content: 'Cargar primeros 20 productos clave con foto y descripción', checked: false },
      { id: 't3-10', type: 'todo', content: 'Realizar pedido de prueba en ambiente de test', checked: false },
      { id: 't3-11', type: 'heading_2', content: 'Paso 3: Entrega de Material y Capacitación' },
      { id: 't3-12', type: 'todo', content: 'Entregar cartel de mostrador y stickers QR', checked: false }
    ]
  },
  {
    id: 'meeting-minutes',
    name: 'Minuta de Reunión / Decision Log',
    description: 'Registra participantes, puntos clave debatidos y compromisos asumidos.',
    icon: '📝',
    coverImage: 'linear-gradient(135deg, #064e3b 0%, #047857 100%)',
    blocks: [
      { id: 't4-1', type: 'heading_1', content: 'Minuta de Reunión Semanal de Operaciones' },
      { id: 't4-2', type: 'callout', content: 'Fecha: Hoy | Participantes: Fundador, Operaciones, Ventas', properties: { icon: '🗓️' } },
      { id: 't4-3', type: 'heading_2', content: 'Temas Tratados' },
      { id: 't4-4', type: 'bullet_list', content: 'Rendimiento de pedidos de la semana anterior vs meta' },
      { id: 't4-5', type: 'bullet_list', content: 'Comentarios recibidos de comercios complementarios' },
      { id: 't4-6', type: 'bullet_list', content: 'Ajuste en costos de logística y soporte' },
      { id: 't4-7', type: 'heading_2', content: 'Decisiones Tomadas' },
      { id: 't4-8', type: 'paragraph', content: 'Se aprueba priorizar comercios con estructura propia de despacho y enfocar las promociones en horario nocturno.' },
      { id: 't4-9', type: 'heading_2', content: 'Próximos Pasos & Dueños' },
      { id: 't4-10', type: 'todo', content: 'Revisar reporte de comercios activos con SecretarIA', checked: false },
      { id: 't4-11', type: 'todo', content: 'Presentar avance de nuevas localidades el próximo lunes', checked: false }
    ]
  },
  {
    id: 'commercial-proposal',
    name: 'Propuesta Comercial para Comercios',
    description: 'Estructura para presentar la propuesta de valor y condiciones a nuevos comercios.',
    icon: '💼',
    coverImage: 'linear-gradient(135deg, #7c2d12 0%, #c2410c 100%)',
    blocks: [
      { id: 't5-1', type: 'heading_1', content: 'Propuesta de Alianza Comercial — WEPI' },
      { id: 't5-2', type: 'callout', content: 'Por qué sumarte: Digitaliza tus ventas sin invertir en tecnología ni desarrollo propio.', properties: { icon: '🤝' } },
      { id: 't5-3', type: 'heading_2', content: 'Beneficios Principales' },
      { id: 't5-4', type: 'bullet_list', content: 'Mayor visibilidad ante miles de clientes en tu localidad' },
      { id: 't5-5', type: 'bullet_list', content: 'Gestión automatizada de pedidos y notificaciones en tiempo real' },
      { id: 't5-6', type: 'bullet_list', content: 'Liquidaciones transparentes y soporte continuo' },
      { id: 't5-7', type: 'heading_2', content: 'Esquema de Comisiones y Modelo' },
      { id: 't5-8', type: 'paragraph', content: 'Solo cobramos una comisión sobre ventas efectivas. Sin costos de mantenimiento fijos durante los primeros 60 días.' },
      { id: 't5-9', type: 'heading_2', content: 'Pasos para Comenzar' },
      { id: 't5-10', type: 'todo', content: 'Firma de convenio comercial digital', checked: false },
      { id: 't5-11', type: 'todo', content: 'Carga de menú / catálogo en 24 horas', checked: false },
      { id: 't5-12', type: 'todo', content: 'Lanzamiento conjunto en redes sociales', checked: false }
    ]
  }
];
