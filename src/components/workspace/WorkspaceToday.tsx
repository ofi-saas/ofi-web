import { useState } from 'react';
import { useStore } from '../../store/useStore';
import {
  Sun,
  CheckCircle2,
  Circle,
  Calendar,
  Users,
  Plus,
  Check,
  ArrowRight,
  Clock,
  FileText,
  Bot
} from 'lucide-react';

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatLongSpanishDate(): string {
  const now = new Date();
  const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
  ];
  return `${days[now.getDay()]} ${now.getDate()} de ${months[now.getMonth()]}`;
}

export default function WorkspaceToday() {
  const {
    projects,
    activeProjectId,
    workspaceSettings,
    workspaceTasks: allWorkspaceTasks,
    workspaceCalendarEvents: allWorkspaceCalendarEvents,
    workspaceCRMContacts: allWorkspaceCRMContacts,
    workspaceDocs: allWorkspaceDocs,
    addWorkspaceTask,
    toggleWorkspaceTask,
    logCRMContactToday,
    setActiveDoc,
    setActiveProject,
    setActiveWorkspaceSection,
    setActiveWorkspaceView
  } = useStore();

  const [quickTask, setQuickTask] = useState('');
  const [holdingScope, setHoldingScope] = useState<'project' | 'all'>('project');
  const todayIso = getTodayIso();

  const activeProject = projects.find(p => p.id === activeProjectId) || projects[0];
  const isGlobal = holdingScope === 'all' && projects.length > 1;
  const matchScope = (x: { projectId?: string }) =>
    isGlobal ? true : (x.projectId || 'default') === activeProjectId;

  const getProjectBadge = (pid?: string) => {
    if (!isGlobal) return null;
    const proj = projects.find(p => p.id === (pid || 'default'));
    return proj ? `${proj.icon} ${proj.name}` : null;
  };

  const workspaceTasks = allWorkspaceTasks.filter(matchScope);
  const workspaceCalendarEvents = allWorkspaceCalendarEvents.filter(matchScope);
  const workspaceCRMContacts = allWorkspaceCRMContacts.filter(matchScope);
  const workspaceDocs = allWorkspaceDocs.filter(matchScope);

  // Tasks due today or overdue (not completed), plus high-priority unscheduled tasks if few
  const dueOrOverdueTasks = workspaceTasks
    .filter(t => !t.completed && t.dueDate && t.dueDate <= todayIso)
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));

  const otherPendingTasks = workspaceTasks
    .filter(t => !t.completed && (!t.dueDate || t.dueDate > todayIso))
    .sort((a, b) => (a.priority === 'high' ? -1 : 1) - (b.priority === 'high' ? -1 : 1))
    .slice(0, Math.max(0, 5 - dueOrOverdueTasks.length));

  const focusTasks = [...dueOrOverdueTasks, ...otherPendingTasks];

  // CRM follow-ups due today or overdue
  const followUpsDue = workspaceCRMContacts
    .filter(c => c.nextFollowUpDate && c.nextFollowUpDate <= todayIso)
    .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''));

  // Today's calendar events
  const todayEvents = workspaceCalendarEvents
    .filter(e => e.date === todayIso)
    .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));

  // Recent docs
  const recentDocs = [...workspaceDocs]
    .filter(d => !d.isArchived)
    .sort((a, b) => b.lastViewedAt - a.lastViewedAt)
    .slice(0, 4);

  const handleQuickTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTask.trim()) return;
    addWorkspaceTask(quickTask, { dueDate: todayIso, priority: 'medium' });
    setQuickTask('');
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-white overflow-hidden">
      {/* Top Bar */}
      <div className="h-12 border-b border-gray-100 flex items-center justify-between px-6 shrink-0 text-xs text-gray-500">
        <div className="flex items-center space-x-2">
          <span className="text-gray-400">Oficina Virtual</span>
          <span className="text-gray-300">/</span>
          <span className="text-gray-800 font-semibold flex items-center space-x-1.5">
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            <span>Hoy</span>
          </span>
        </div>

        <div className="flex items-center space-x-2">
          {projects.length > 1 && (
            <div className="flex bg-gray-100 p-0.5 rounded-lg text-[11px] font-semibold">
              <button
                onClick={() => setHoldingScope('project')}
                className={`px-2 py-0.5 rounded-md transition-all ${
                  !isGlobal ? 'bg-white text-indigo-700 shadow-2xs' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                {activeProject?.icon} {activeProject?.name}
              </button>
              <button
                onClick={() => setHoldingScope('all')}
                className={`px-2 py-0.5 rounded-md transition-all ${
                  isGlobal ? 'bg-white text-indigo-700 shadow-2xs' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                Todos ({projects.length})
              </button>
            </div>
          )}
          {workspaceSettings.showOperationMode && (
            <button
              onClick={() => setActiveWorkspaceView('command_center')}
              className="flex items-center space-x-1.5 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg font-semibold transition-colors"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Hablar con SecretarIA</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-8 py-8 space-y-6">
          {/* Greeting Header */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                {formatLongSpanishDate()}
              </p>
              <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight mt-0.5">
                Tu enfoque de hoy
              </h1>
              <p className="text-xs text-gray-500 mt-1">
                Todo lo que tienes para ejecutar hoy en un solo vistazo (0 tokens).
              </p>
            </div>

            <div className="flex items-center space-x-2.5 text-center">
              <div className="px-3 py-2 rounded-xl bg-indigo-50/70 border border-indigo-100 min-w-[76px]">
                <span className="text-lg font-bold text-indigo-700 block leading-none">{focusTasks.length}</span>
                <span className="text-[10px] font-semibold uppercase text-indigo-500">Tareas</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-amber-50/70 border border-amber-100 min-w-[76px]">
                <span className="text-lg font-bold text-amber-700 block leading-none">{followUpsDue.length}</span>
                <span className="text-[10px] font-semibold uppercase text-amber-600">Seguim.</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-100 min-w-[76px]">
                <span className="text-lg font-bold text-emerald-700 block leading-none">{todayEvents.length}</span>
                <span className="text-[10px] font-semibold uppercase text-emerald-600">Eventos</span>
              </div>
            </div>
          </div>

          {/* Quick Capture Task for Today */}
          <form
            onSubmit={handleQuickTaskSubmit}
            className="flex items-center space-x-2.5 p-2.5 pl-4 bg-gray-50 border border-gray-200 rounded-2xl focus-within:bg-white focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100 transition-all"
          >
            <Plus className="w-4 h-4 text-indigo-500 shrink-0" />
            <input
              type="text"
              value={quickTask}
              onChange={(e) => setQuickTask(e.target.value)}
              placeholder="Anota algo rápido para hacer hoy y presiona Enter..."
              className="flex-1 bg-transparent border-none outline-none text-sm text-gray-800 placeholder:text-gray-400"
            />
            <button
              type="submit"
              disabled={!quickTask.trim()}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold rounded-xl transition-colors shrink-0"
            >
              Agregar para hoy
            </button>
          </form>

          {/* Two-column Execution Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Column 1: Focus Tasks */}
            <div className="p-5 bg-white border border-gray-200/90 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-gray-900 flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                  <span>Tareas prioritarias</span>
                </h2>
                <button
                  onClick={() => setActiveWorkspaceSection('tasks')}
                  className="text-xs text-indigo-600 hover:underline font-medium flex items-center"
                >
                  <span>Ver todas</span>
                  <ArrowRight className="w-3 h-3 ml-1" />
                </button>
              </div>

              {focusTasks.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-400">
                  ¡Sin tareas pendientes por ahora! Disfruta el espacio libre o anota tu próxima acción arriba.
                </div>
              ) : (
                <div className="space-y-2">
                  {focusTasks.map(task => {
                    const isOverdue = task.dueDate && task.dueDate < todayIso;
                    const isToday = task.dueDate === todayIso;
                    return (
                      <div
                        key={task.id}
                        className="flex items-start space-x-2.5 p-2.5 rounded-xl bg-gray-50/70 hover:bg-indigo-50/40 border border-gray-100 transition-colors"
                      >
                        <button
                          onClick={() => toggleWorkspaceTask(task.id)}
                          className="mt-0.5 text-gray-400 hover:text-indigo-600 shrink-0"
                          title="Completar tarea"
                        >
                          <Circle className="w-4 h-4" />
                        </button>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-gray-800 break-words">{task.title}</p>
                          <div className="flex items-center space-x-2 mt-1">
                            {isOverdue && (
                              <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">
                                Vencida
                              </span>
                            )}
                            {isToday && (
                              <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                Hoy
                              </span>
                            )}
                            {task.priority === 'high' && (
                              <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">
                                Alta
                              </span>
                            )}
                            {getProjectBadge(task.projectId) && (
                              <span className="text-[10px] font-medium text-gray-500 bg-white border border-gray-200 px-1.5 py-0.5 rounded">
                                {getProjectBadge(task.projectId)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Column 2: Agenda + CRM Follow-ups */}
            <div className="space-y-5">
              {/* Today's Events */}
              <div className="p-5 bg-white border border-gray-200/90 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-gray-900 flex items-center space-x-2">
                    <Calendar className="w-4 h-4 text-emerald-600" />
                    <span>Agenda de hoy</span>
                  </h2>
                  <button
                    onClick={() => setActiveWorkspaceSection('calendar')}
                    className="text-xs text-indigo-600 hover:underline font-medium flex items-center"
                  >
                    <span>Calendario</span>
                    <ArrowRight className="w-3 h-3 ml-1" />
                  </button>
                </div>

                {todayEvents.length === 0 ? (
                  <p className="py-4 text-center text-xs text-gray-400">No hay eventos agendados hoy.</p>
                ) : (
                  <div className="space-y-2">
                    {todayEvents.map(ev => (
                      <div key={ev.id} className="p-2.5 rounded-xl bg-gray-50/80 border border-gray-100 flex items-center space-x-2.5">
                        <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-gray-800 truncate">
                            {ev.time ? `${ev.time} — ` : ''}{ev.title}
                          </p>
                          {ev.notes && <p className="text-[11px] text-gray-400 truncate">{ev.notes}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* CRM Follow-ups */}
              <div className="p-5 bg-white border border-gray-200/90 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-gray-900 flex items-center space-x-2">
                    <Users className="w-4 h-4 text-amber-600" />
                    <span>Seguimientos ({workspaceSettings.crmEntityLabel})</span>
                  </h2>
                  <button
                    onClick={() => setActiveWorkspaceSection('crm')}
                    className="text-xs text-indigo-600 hover:underline font-medium flex items-center"
                  >
                    <span>Abrir CRM</span>
                    <ArrowRight className="w-3 h-3 ml-1" />
                  </button>
                </div>

                {followUpsDue.length === 0 ? (
                  <p className="py-4 text-center text-xs text-gray-400">Sin seguimientos pendientes para hoy.</p>
                ) : (
                  <div className="space-y-2">
                    {followUpsDue.map(contact => (
                      <div
                        key={contact.id}
                        className="p-2.5 rounded-xl bg-amber-50/50 border border-amber-200/70 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 truncate">{contact.name}</p>
                          <p className="text-[11px] text-gray-500 truncate">
                            {contact.company || contact.status} · {contact.nextFollowUpDate === todayIso ? 'Hoy' : `Vencido (${contact.nextFollowUpDate})`}
                          </p>
                        </div>
                        <button
                          onClick={() => logCRMContactToday(contact.id)}
                          className="shrink-0 flex items-center space-x-1 px-2 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-semibold"
                        >
                          <Check className="w-3 h-3" />
                          <span>Contactado</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Documents */}
          {recentDocs.length > 0 && (
            <div className="pt-2 space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 flex items-center space-x-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>Continuar donde dejaste</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {recentDocs.map(doc => (
                    <button
                    key={doc.id}
                    onClick={() => {
                      if (doc.projectId && doc.projectId !== activeProjectId) {
                        setActiveProject(doc.projectId);
                      }
                      setActiveDoc(doc.id);
                    }}
                    className="p-3.5 text-left bg-gray-50/70 hover:bg-indigo-50/50 border border-gray-200/80 hover:border-indigo-200 rounded-2xl transition-all group"
                  >
                    <span className="text-xl block mb-1.5">{doc.icon || '📄'}</span>
                    <p className="text-xs font-bold text-gray-800 group-hover:text-indigo-700 truncate">
                      {doc.title || 'Sin título'}
                    </p>
                    <p className="text-[11px] text-gray-400 line-clamp-2 mt-0.5">
                      {doc.rawTextPreview || 'Abrir página...'}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
