import { useStore } from '../../store/useStore';
import WorkspaceSidebar from './WorkspaceSidebar';
import WorkspaceEditor from './WorkspaceEditor';
import WorkspaceTasks from './WorkspaceTasks';
import WorkspaceCalendar from './WorkspaceCalendar';
import WorkspaceCRM from './WorkspaceCRM';
import WorkspaceToday from './WorkspaceToday';
import { Search, ArrowRight, CheckCircle2, Circle, Users, Calendar } from 'lucide-react';

export default function WorkspaceView() {
  const {
    activeProjectId,
    activeWorkspaceSection,
    setActiveWorkspaceSection,
    workspaceDocs: allWorkspaceDocs,
    workspaceTasks: allWorkspaceTasks,
    workspaceCRMContacts: allWorkspaceCRMContacts,
    workspaceCalendarEvents: allWorkspaceCalendarEvents,
    workspaceSearchQuery,
    setWorkspaceSearchQuery,
    setActiveDoc,
    toggleWorkspaceTask
  } = useStore();

  const inProject = (x: { projectId?: string }) => (x.projectId || 'default') === activeProjectId;
  const workspaceDocs = allWorkspaceDocs.filter(inProject);
  const workspaceTasks = allWorkspaceTasks.filter(inProject);
  const workspaceCRMContacts = allWorkspaceCRMContacts.filter(inProject);
  const workspaceCalendarEvents = allWorkspaceCalendarEvents.filter(inProject);

  const q = workspaceSearchQuery.trim().toLowerCase();
  const isSearching = !!q;

  const searchResults = isSearching
    ? workspaceDocs.filter(doc =>
        (doc.title && doc.title.toLowerCase().includes(q)) ||
        (doc.rawTextPreview && doc.rawTextPreview.replace(/<[^>]*>/g, '').toLowerCase().includes(q)) ||
        doc.blocks.some(b => (b.content || '').replace(/<[^>]*>/g, '').toLowerCase().includes(q))
      )
    : [];

  const matchingTasks = isSearching
    ? workspaceTasks.filter(t =>
        t.title.toLowerCase().includes(q) ||
        (t.notes && t.notes.toLowerCase().includes(q))
      )
    : [];

  const matchingContacts = isSearching
    ? workspaceCRMContacts.filter(c =>
        c.name.toLowerCase().includes(q) ||
        (c.company && c.company.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.notes && c.notes.toLowerCase().includes(q)) ||
        Object.values(c.customValues || {}).some(v => v && v.toLowerCase().includes(q))
      )
    : [];

  const matchingEvents = isSearching
    ? workspaceCalendarEvents.filter(e =>
        e.title.toLowerCase().includes(q) ||
        (e.notes && e.notes.toLowerCase().includes(q))
      )
    : [];

  const hasAnyResults =
    searchResults.length > 0 ||
    matchingTasks.length > 0 ||
    matchingContacts.length > 0 ||
    matchingEvents.length > 0;

  return (
    <div className="flex h-full w-full bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden relative">
      
      {/* Left Workspace Tree Sidebar */}
      <WorkspaceSidebar />

      {/* Main Content Area: Search Overlay OR Active Section */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        {isSearching ? (
          <div className="flex-1 p-8 overflow-y-auto bg-gray-50/50">
            <div className="max-w-2xl mx-auto space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-gray-200">
                <div className="flex items-center space-x-2 text-gray-700">
                  <Search className="w-5 h-5 text-indigo-600" />
                  <h3 className="font-bold text-sm">
                    Resultados para: <span className="text-indigo-600">"{workspaceSearchQuery}"</span>
                  </h3>
                </div>
                <button
                  onClick={() => setWorkspaceSearchQuery('')}
                  className="text-xs text-gray-400 hover:text-gray-600"
                >
                  Limpiar búsqueda
                </button>
              </div>

              {!hasAnyResults ? (
                <div className="text-center py-12 text-gray-400 text-sm">
                  No se encontraron páginas, tareas, contactos ni eventos con ese término.
                </div>
              ) : (
                <div className="space-y-6">
                  {matchingContacts.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Contactos CRM</h4>
                      {matchingContacts.map(c => (
                        <div
                          key={c.id}
                          onClick={() => {
                            setActiveWorkspaceSection('crm');
                            setWorkspaceSearchQuery('');
                          }}
                          className="p-3.5 bg-white hover:bg-indigo-50/40 border border-gray-200 hover:border-indigo-200 rounded-2xl cursor-pointer transition-all shadow-2xs flex items-center justify-between"
                        >
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <Users className="w-4 h-4 text-indigo-500 shrink-0" />
                            <div className="truncate">
                              <span className="text-sm font-semibold text-gray-800">{c.name}</span>
                              {c.company && <span className="text-xs text-gray-400 ml-2">{c.company}</span>}
                            </div>
                          </div>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 shrink-0">
                            {c.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {matchingEvents.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Eventos de Calendario</h4>
                      {matchingEvents.map(ev => (
                        <div
                          key={ev.id}
                          onClick={() => {
                            setActiveWorkspaceSection('calendar');
                            setWorkspaceSearchQuery('');
                          }}
                          className="p-3.5 bg-white hover:bg-indigo-50/40 border border-gray-200 hover:border-indigo-200 rounded-2xl cursor-pointer transition-all shadow-2xs flex items-center justify-between"
                        >
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <Calendar className="w-4 h-4 text-indigo-500 shrink-0" />
                            <span className="text-sm font-medium text-gray-800 truncate">{ev.title}</span>
                          </div>
                          <span className="text-xs text-gray-400 shrink-0">
                            {ev.date}{ev.time ? ` ${ev.time}` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {matchingTasks.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Tareas</h4>
                      {matchingTasks.map(task => (
                        <div
                          key={task.id}
                          onClick={() => {
                            setActiveWorkspaceSection('tasks');
                            setWorkspaceSearchQuery('');
                          }}
                          className="p-3.5 bg-white hover:bg-indigo-50/40 border border-gray-200 hover:border-indigo-200 rounded-2xl cursor-pointer transition-all shadow-2xs flex items-center justify-between"
                        >
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleWorkspaceTask(task.id);
                              }}
                              className="text-gray-400 hover:text-indigo-600 shrink-0"
                            >
                              {task.completed ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                              ) : (
                                <Circle className="w-4 h-4" />
                              )}
                            </button>
                            <span className={`text-sm font-medium truncate ${task.completed ? 'line-through text-gray-400' : 'text-gray-800'}`}>
                              {task.title}
                            </span>
                          </div>
                          <ArrowRight className="w-4 h-4 text-gray-300 shrink-0" />
                        </div>
                      ))}
                    </div>
                  )}

                  {searchResults.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Páginas y Notas</h4>
                      {searchResults.map(doc => (
                        <div
                          key={doc.id}
                          onClick={() => {
                            setActiveDoc(doc.id);
                            setWorkspaceSearchQuery('');
                          }}
                          className="p-4 bg-white hover:bg-indigo-50/40 border border-gray-200 hover:border-indigo-200 rounded-2xl cursor-pointer transition-all shadow-2xs group"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2.5">
                              <span className="text-lg">{doc.icon || '📄'}</span>
                              <h4 className="text-sm font-bold text-gray-800 group-hover:text-indigo-600 transition-colors">
                                {doc.title || 'Sin título'}
                              </h4>
                            </div>
                            <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
                          </div>
                          <p className="text-xs text-gray-500 mt-1 line-clamp-2 pl-7">
                            {doc.rawTextPreview || 'Página sin contenido previo.'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : activeWorkspaceSection === 'today' ? (
          <WorkspaceToday />
        ) : activeWorkspaceSection === 'tasks' ? (
          <WorkspaceTasks />
        ) : activeWorkspaceSection === 'calendar' ? (
          <WorkspaceCalendar />
        ) : activeWorkspaceSection === 'crm' ? (
          <WorkspaceCRM />
        ) : (
          <WorkspaceEditor />
        )}
      </div>

    </div>
  );
}
