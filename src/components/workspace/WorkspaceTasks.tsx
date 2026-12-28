import { useState } from 'react';
import { useStore } from '../../store/useStore';
import type { TaskPriority, WorkspaceTask } from '../../store/useStore';
import {
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Calendar,
  Flag,
  Folder,
  Pencil,
  Check,
  X,
  CheckSquare
} from 'lucide-react';

const PRIORITY_META: Record<TaskPriority, { label: string; badgeClass: string }> = {
  high: { label: 'Alta', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  medium: { label: 'Normal', badgeClass: 'bg-gray-100 text-gray-600 border-gray-200' },
  low: { label: 'Baja', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDueDate(isoDate: string): { text: string; tone: 'overdue' | 'today' | 'upcoming' } {
  const today = getTodayIso();
  if (isoDate === today) return { text: 'Hoy', tone: 'today' };
  if (isoDate < today) return { text: `Vencida (${isoDate.slice(5)})`, tone: 'overdue' };
  const [y, m, d] = isoDate.split('-');
  return { text: `${d}/${m}${y !== today.slice(0, 4) ? '/' + y : ''}`, tone: 'upcoming' };
}

export default function WorkspaceTasks() {
  const {
    activeProjectId,
    workspaceTasks: allWorkspaceTasks,
    workspaceFolders: allWorkspaceFolders,
    addWorkspaceTask,
    toggleWorkspaceTask,
    updateWorkspaceTask,
    deleteWorkspaceTask,
    clearCompletedWorkspaceTasks
  } = useStore();

  const workspaceTasks = allWorkspaceTasks.filter(t => (t.projectId || 'default') === activeProjectId);
  const workspaceFolders = allWorkspaceFolders.filter(f => (f.projectId || 'default') === activeProjectId);

  const [newTitle, setNewTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [showNotesInput, setShowNotesInput] = useState(false);
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [newDueDate, setNewDueDate] = useState<string>('');
  const [newFolderId, setNewFolderId] = useState<string>('');

  const [filter, setFilter] = useState<'pending' | 'all' | 'completed'>('pending');
  const [folderFilter, setFolderFilter] = useState<string>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const handleAdd = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!newTitle.trim()) return;
    addWorkspaceTask(newTitle, {
      priority: newPriority,
      dueDate: newDueDate || null,
      folderId: newFolderId || null,
      notes: newNotes
    });
    setNewTitle('');
    setNewNotes('');
    setShowNotesInput(false);
    setNewPriority('medium');
    setNewDueDate('');
  };

  const handleStartEdit = (task: WorkspaceTask) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditNotes(task.notes || '');
  };

  const handleSaveEdit = (id: string) => {
    if (editTitle.trim()) {
      updateWorkspaceTask(id, {
        title: editTitle.trim(),
        notes: editNotes.trim() || undefined
      });
    }
    setEditingId(null);
  };

  const pendingCount = workspaceTasks.filter(t => !t.completed).length;
  const completedCount = workspaceTasks.filter(t => t.completed).length;

  const priorityRank: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

  const visibleTasks = workspaceTasks
    .filter(t => {
      if (filter === 'pending' && t.completed) return false;
      if (filter === 'completed' && !t.completed) return false;
      if (folderFilter === 'none' && t.folderId) return false;
      if (folderFilter !== 'all' && folderFilter !== 'none' && t.folderId !== folderFilter) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (priorityRank[a.priority] !== priorityRank[b.priority]) {
        return priorityRank[a.priority] - priorityRank[b.priority];
      }
      return b.createdAt - a.createdAt;
    });

  return (
    <div className="flex-1 flex flex-col h-full bg-white overflow-hidden">
      {/* Top Bar */}
      <div className="h-12 border-b border-gray-100 flex items-center justify-between px-6 shrink-0 text-xs text-gray-500">
        <div className="flex items-center space-x-2">
          <span className="text-gray-400">Workspace</span>
          <span className="text-gray-300">/</span>
          <span className="text-gray-800 font-semibold flex items-center space-x-1.5">
            <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
            <span>Tareas</span>
          </span>
        </div>

        <div className="flex items-center space-x-2">
          {completedCount > 0 && (
            <button
              onClick={() => {
                if (confirm(`¿Eliminar las ${completedCount} tareas completadas?`)) {
                  clearCompletedWorkspaceTasks();
                }
              }}
              className="text-xs px-2.5 py-1 text-gray-500 hover:text-red-600 hover:bg-red-50 border border-gray-200 rounded-lg transition-colors"
            >
              Limpiar completadas ({completedCount})
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-8 py-8 space-y-6">
          {/* Header */}
          <div className="flex items-end justify-between">
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Tareas</h1>
              <p className="text-sm text-gray-500 mt-1">
                Anota todo lo que necesitas hacer para no olvidarlo. Se guarda automáticamente sin gastar tokens.
              </p>
            </div>
            <div className="text-right hidden sm:block">
              <span className="text-2xl font-bold text-indigo-600">{pendingCount}</span>
              <span className="block text-[11px] text-gray-400 uppercase font-semibold tracking-wider">
                {pendingCount === 1 ? 'Pendiente' : 'Pendientes'}
              </span>
            </div>
          </div>

          {/* Quick Add Task Form */}
          <form
            onSubmit={handleAdd}
            className="bg-gray-50/80 border border-gray-200 rounded-2xl p-3.5 focus-within:bg-white focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100 transition-all space-y-2.5"
          >
            <div className="flex items-center space-x-2.5">
              <Plus className="w-4 h-4 text-indigo-500 shrink-0 ml-1" />
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Agregar una tarea... (Ej: Enviar presupuesto, llamar al proveedor, subir diseño)"
                className="flex-1 bg-transparent border-none outline-none text-sm text-gray-800 placeholder:text-gray-400"
              />
              <button
                type="submit"
                disabled={!newTitle.trim()}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold rounded-xl transition-colors shrink-0 shadow-2xs"
              >
                Agregar
              </button>
            </div>

            {showNotesInput && (
              <div className="pl-7">
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Nota breve o detalle opcional..."
                  className="w-full text-xs text-gray-600 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-indigo-400"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pl-7 pt-1 border-t border-gray-200/60 text-xs">
              {/* Priority selector */}
              <div className="flex items-center space-x-1">
                <Flag className="w-3 h-3 text-gray-400" />
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                  className="bg-white border border-gray-200 rounded-lg px-2 py-1 text-[11px] text-gray-600 outline-none cursor-pointer"
                >
                  <option value="high">Prioridad Alta</option>
                  <option value="medium">Prioridad Normal</option>
                  <option value="low">Prioridad Baja</option>
                </select>
              </div>

              {/* Optional due date */}
              <div className="flex items-center space-x-1">
                <Calendar className="w-3 h-3 text-gray-400" />
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="bg-white border border-gray-200 rounded-lg px-2 py-0.5 text-[11px] text-gray-600 outline-none cursor-pointer"
                  title="Fecha límite opcional"
                />
                {!newDueDate && (
                  <button
                    type="button"
                    onClick={() => setNewDueDate(getTodayIso())}
                    className="text-[11px] text-indigo-600 hover:underline px-1"
                  >
                    Hoy
                  </button>
                )}
              </div>

              {/* Optional project/folder link */}
              {workspaceFolders.length > 0 && (
                <div className="flex items-center space-x-1">
                  <Folder className="w-3 h-3 text-gray-400" />
                  <select
                    value={newFolderId}
                    onChange={(e) => setNewFolderId(e.target.value)}
                    className="bg-white border border-gray-200 rounded-lg px-2 py-1 text-[11px] text-gray-600 outline-none cursor-pointer max-w-[160px]"
                  >
                    <option value="">Sin proyecto</option>
                    {workspaceFolders.map(f => (
                      <option key={f.id} value={f.id}>
                        {f.icon || '📁'} {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowNotesInput(v => !v)}
                className="text-[11px] text-gray-500 hover:text-indigo-600 ml-auto"
              >
                {showNotesInput ? 'Ocultar nota' : '+ Agregar nota'}
              </button>
            </div>
          </form>

          {/* Filters Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex bg-gray-100 p-1 rounded-xl text-xs font-medium">
              <button
                onClick={() => setFilter('pending')}
                className={`px-3 py-1 rounded-lg transition-all ${
                  filter === 'pending' ? 'bg-white text-indigo-700 shadow-2xs font-semibold' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                Pendientes ({pendingCount})
              </button>
              <button
                onClick={() => setFilter('all')}
                className={`px-3 py-1 rounded-lg transition-all ${
                  filter === 'all' ? 'bg-white text-indigo-700 shadow-2xs font-semibold' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                Todas ({workspaceTasks.length})
              </button>
              <button
                onClick={() => setFilter('completed')}
                className={`px-3 py-1 rounded-lg transition-all ${
                  filter === 'completed' ? 'bg-white text-emerald-700 shadow-2xs font-semibold' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                Completadas ({completedCount})
              </button>
            </div>

            {workspaceFolders.length > 0 && (
              <select
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="text-xs bg-white border border-gray-200 rounded-xl px-2.5 py-1.5 text-gray-600 outline-none cursor-pointer"
              >
                <option value="all">Todos los proyectos</option>
                <option value="none">Sin proyecto</option>
                {workspaceFolders.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.icon || '📁'} {f.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Task List */}
          <div className="space-y-2 pb-16">
            {visibleTasks.length === 0 ? (
              <div className="text-center py-14 border border-dashed border-gray-200 rounded-2xl bg-gray-50/40">
                <CheckCircle2 className="w-9 h-9 text-gray-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-600">
                  {filter === 'pending'
                    ? '¡No tienes tareas pendientes!'
                    : filter === 'completed'
                      ? 'Todavía no completaste ninguna tarea.'
                      : 'Aún no agregaste tareas.'}
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  Usa la barra de arriba para registrar lo próximo que no quieres olvidar.
                </p>
              </div>
            ) : (
              visibleTasks.map(task => {
                const folder = task.folderId ? workspaceFolders.find(f => f.id === task.folderId) : null;
                const due = task.dueDate ? formatDueDate(task.dueDate) : null;
                const isEditing = editingId === task.id;

                return (
                  <div
                    key={task.id}
                    className={`group flex items-start space-x-3 p-3.5 rounded-2xl border transition-all ${
                      task.completed
                        ? 'bg-gray-50/70 border-gray-100'
                        : 'bg-white border-gray-200/80 hover:border-indigo-200 hover:shadow-2xs'
                    }`}
                  >
                    {/* Marker / Checkbox */}
                    <button
                      onClick={() => toggleWorkspaceTask(task.id)}
                      title={task.completed ? 'Marcar como pendiente' : 'Marcar como completada'}
                      className="mt-0.5 text-gray-400 hover:text-indigo-600 transition-colors shrink-0"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            autoFocus
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveEdit(task.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="w-full text-sm font-medium text-gray-900 bg-gray-50 border border-indigo-400 rounded-lg px-2.5 py-1 outline-none"
                          />
                          <input
                            type="text"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveEdit(task.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            placeholder="Nota opcional..."
                            className="w-full text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1 outline-none focus:border-indigo-400"
                          />
                          <div className="flex items-center space-x-1.5">
                            <button
                              onClick={() => handleSaveEdit(task.id)}
                              className="flex items-center space-x-1 px-2.5 py-1 bg-indigo-600 text-white rounded-lg text-xs font-medium"
                            >
                              <Check className="w-3 h-3" />
                              <span>Guardar</span>
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="flex items-center space-x-1 px-2.5 py-1 bg-gray-100 text-gray-600 rounded-lg text-xs"
                            >
                              <X className="w-3 h-3" />
                              <span>Cancelar</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p
                            onDoubleClick={() => handleStartEdit(task)}
                            className={`text-sm font-medium break-words leading-snug ${
                              task.completed ? 'line-through text-gray-400' : 'text-gray-800'
                            }`}
                          >
                            {task.title}
                          </p>
                          {task.notes && (
                            <p className={`text-xs mt-1 break-words ${task.completed ? 'text-gray-400' : 'text-gray-500'}`}>
                              {task.notes}
                            </p>
                          )}

                          {/* Metadata Badges */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            {task.priority !== 'medium' && (
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                  PRIORITY_META[task.priority].badgeClass
                                }`}
                              >
                                {PRIORITY_META[task.priority].label}
                              </span>
                            )}
                            {due && (
                              <span
                                className={`text-[10px] font-medium px-2 py-0.5 rounded-full border flex items-center space-x-1 ${
                                  task.completed
                                    ? 'bg-gray-100 text-gray-400 border-gray-200'
                                    : due.tone === 'overdue'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : due.tone === 'today'
                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                        : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                }`}
                              >
                                <Calendar className="w-2.5 h-2.5" />
                                <span>{due.text}</span>
                              </span>
                            )}
                            {folder && (
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 border border-gray-200">
                                {folder.icon || '📁'} {folder.name}
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Actions: Edit & Delete */}
                    {!isEditing && (
                      <div className="flex items-center space-x-1 opacity-70 sm:opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          onClick={() => handleStartEdit(task)}
                          title="Editar tarea"
                          className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteWorkspaceTask(task.id)}
                          title="Eliminar tarea"
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
