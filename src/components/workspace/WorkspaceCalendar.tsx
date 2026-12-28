import { useMemo, useState } from 'react';
import { useStore } from '../../store/useStore';
import type { CalendarEventColor } from '../../store/useStore';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Clock,
  CheckCircle2,
  Circle,
  Users,
  Check
} from 'lucide-react';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const COLOR_STYLES: Record<CalendarEventColor, { dot: string; pill: string; border: string; label: string }> = {
  indigo: { dot: 'bg-indigo-500', pill: 'bg-indigo-50 text-indigo-700', border: 'border-indigo-200', label: 'Índigo' },
  emerald: { dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700', border: 'border-emerald-200', label: 'Verde' },
  amber: { dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-800', border: 'border-amber-200', label: 'Ámbar' },
  rose: { dot: 'bg-rose-500', pill: 'bg-rose-50 text-rose-700', border: 'border-rose-200', label: 'Rojo' },
  sky: { dot: 'bg-sky-500', pill: 'bg-sky-50 text-sky-700', border: 'border-sky-200', label: 'Celeste' }
};

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  return `${dayNames[dateObj.getDay()]} ${d} de ${MONTH_NAMES[m - 1].toLowerCase()}`;
}

export default function WorkspaceCalendar() {
  const {
    activeProjectId,
    workspaceCalendarEvents: allWorkspaceCalendarEvents,
    workspaceTasks: allWorkspaceTasks,
    workspaceCRMContacts: allWorkspaceCRMContacts,
    addCalendarEvent,
    deleteCalendarEvent,
    toggleWorkspaceTask,
    addWorkspaceTask,
    logCRMContactToday,
    setActiveWorkspaceSection
  } = useStore();

  const inProject = (x: { projectId?: string }) => (x.projectId || 'default') === activeProjectId;
  const workspaceCalendarEvents = allWorkspaceCalendarEvents.filter(inProject);
  const workspaceTasks = allWorkspaceTasks.filter(inProject);
  const workspaceCRMContacts = allWorkspaceCRMContacts.filter(inProject);

  const todayIso = getTodayIso();
  const [todayYear, todayMonth] = todayIso.split('-').map(Number);

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth - 1); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(todayIso);

  // Quick-add form in selected day panel
  const [addMode, setAddMode] = useState<'event' | 'task'>('event');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [color, setColor] = useState<CalendarEventColor>('indigo');
  const [notes, setNotes] = useState('');
  const [contactId, setContactId] = useState('');

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(todayYear);
    setViewMonth(todayMonth - 1);
    setSelectedDate(todayIso);
  };

  // Build 42-cell calendar grid (Monday first)
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7; // Mon=0 ... Sun=6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: { iso: string; day: number; isCurrentMonth: boolean }[] = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const prevDay = daysInPrevMonth - i;
      const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({ iso: toIsoDate(prevYear, prevMonth, prevDay), day: prevDay, isCurrentMonth: false });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ iso: toIsoDate(viewYear, viewMonth, d), day: d, isCurrentMonth: true });
    }

    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
      const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
      const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({ iso: toIsoDate(nextYear, nextMonth, d), day: d, isCurrentMonth: false });
    }

    return cells;
  }, [viewYear, viewMonth]);

  // Index items by ISO date for instant O(1) lookup per cell
  const itemsByDate = useMemo(() => {
    const map: Record<string, {
      events: typeof workspaceCalendarEvents;
      tasks: typeof workspaceTasks;
      followUps: typeof workspaceCRMContacts;
    }> = {};

    const ensure = (iso: string) => {
      if (!map[iso]) map[iso] = { events: [], tasks: [], followUps: [] };
      return map[iso];
    };

    workspaceCalendarEvents.forEach(ev => {
      if (ev.date) ensure(ev.date).events.push(ev);
    });

    workspaceTasks.forEach(t => {
      if (t.dueDate) ensure(t.dueDate).tasks.push(t);
    });

    workspaceCRMContacts.forEach(c => {
      if (c.nextFollowUpDate) ensure(c.nextFollowUpDate).followUps.push(c);
    });

    return map;
  }, [workspaceCalendarEvents, workspaceTasks, workspaceCRMContacts]);

  const selectedDayData = itemsByDate[selectedDate] || { events: [], tasks: [], followUps: [] };
  const sortedDayEvents = [...selectedDayData.events].sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (addMode === 'event') {
      addCalendarEvent(title, selectedDate, {
        time: time || undefined,
        color,
        notes: notes || undefined,
        contactId: contactId || null
      });
    } else {
      addWorkspaceTask(title, {
        dueDate: selectedDate,
        notes: notes || undefined
      });
    }

    setTitle('');
    setTime('');
    setNotes('');
    setContactId('');
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-white overflow-hidden">
      {/* Top Bar */}
      <div className="h-12 border-b border-gray-100 flex items-center justify-between px-6 shrink-0 text-xs text-gray-500">
        <div className="flex items-center space-x-2">
          <span className="text-gray-400">Workspace</span>
          <span className="text-gray-300">/</span>
          <span className="text-gray-800 font-semibold flex items-center space-x-1.5">
            <CalendarIcon className="w-3.5 h-3.5 text-indigo-600" />
            <span>Calendario</span>
          </span>
        </div>

        <div className="flex items-center space-x-2">
          <span className="hidden sm:flex items-center space-x-3 text-[11px] text-gray-400 mr-2">
            <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-indigo-500 mr-1" />Eventos</span>
            <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-emerald-500 mr-1" />Tareas</span>
            <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-amber-500 mr-1" />Seguimientos CRM</span>
          </span>
          <button
            onClick={handleJumpToday}
            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold rounded-lg transition-colors"
          >
            Hoy
          </button>
        </div>
      </div>

      {/* Main Split: Calendar Grid + Selected Day Agenda */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Monthly Calendar */}
        <div className="flex-1 flex flex-col p-6 overflow-y-auto min-w-0">
          {/* Month Header */}
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">
              {MONTH_NAMES[viewMonth]} <span className="text-gray-400 font-semibold">{viewYear}</span>
            </h1>
            <div className="flex items-center space-x-1">
              <button
                onClick={handlePrevMonth}
                className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-600 transition-colors"
                title="Mes anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleNextMonth}
                className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-600 transition-colors"
                title="Mes siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map(day => (
              <div key={day} className="text-center text-[11px] font-bold text-gray-400 uppercase py-1">
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 flex-1 auto-rows-fr">
            {calendarCells.map(cell => {
              const data = itemsByDate[cell.iso];
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDate;
              const evList = data?.events || [];
              const taskList = data?.tasks || [];
              const followUpList = data?.followUps || [];
              const totalCount = evList.length + taskList.length + followUpList.length;

              return (
                <button
                  key={cell.iso}
                  onClick={() => setSelectedDate(cell.iso)}
                  className={`min-h-[82px] p-1.5 rounded-xl border text-left flex flex-col transition-all ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-100'
                      : cell.isCurrentMonth
                        ? 'border-gray-100 bg-white hover:border-gray-300 hover:bg-gray-50/50'
                        : 'border-transparent bg-gray-50/40 text-gray-300 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span
                      className={`text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full ${
                        isToday
                          ? 'bg-indigo-600 text-white'
                          : cell.isCurrentMonth
                            ? 'text-gray-700'
                            : 'text-gray-300'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {totalCount > 0 && (
                      <span className="text-[10px] font-bold text-gray-400">{totalCount}</span>
                    )}
                  </div>

                  {/* Mini item previews (max 3) */}
                  <div className="space-y-0.5 w-full overflow-hidden">
                    {evList.slice(0, 2).map(ev => (
                      <div
                        key={ev.id}
                        className={`text-[10px] px-1.5 py-0.5 rounded truncate font-medium ${COLOR_STYLES[ev.color].pill}`}
                      >
                        {ev.time ? `${ev.time} ` : ''}{ev.title}
                      </div>
                    ))}
                    {followUpList.slice(0, Math.max(0, 2 - evList.length)).map(c => (
                      <div
                        key={c.id}
                        className="text-[10px] px-1.5 py-0.5 rounded truncate font-medium bg-amber-50 text-amber-800"
                      >
                        👤 {c.name}
                      </div>
                    ))}
                    {taskList.slice(0, Math.max(0, 3 - evList.length - followUpList.length)).map(t => (
                      <div
                        key={t.id}
                        className={`text-[10px] px-1.5 py-0.5 rounded truncate ${
                          t.completed
                            ? 'bg-gray-100 text-gray-400 line-through'
                            : 'bg-emerald-50 text-emerald-700 font-medium'
                        }`}
                      >
                        ✓ {t.title}
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Selected Day Agenda & Quick Add */}
        <div className="w-full lg:w-80 xl:w-96 border-t lg:border-t-0 lg:border-l border-gray-100 bg-[#fcfcfd] flex flex-col overflow-hidden shrink-0">
          <div className="p-4 border-b border-gray-100 bg-white">
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
              {selectedDate === todayIso ? 'Hoy' : 'Agenda del día'}
            </p>
            <h2 className="text-base font-bold text-gray-900 capitalize mt-0.5">
              {formatReadableDate(selectedDate)}
            </h2>
          </div>

          {/* Quick Add Event / Task for Selected Day */}
          <form onSubmit={handleQuickAdd} className="p-4 border-b border-gray-100 bg-white/80 space-y-2.5">
            <div className="flex bg-gray-100 p-0.5 rounded-lg text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setAddMode('event')}
                className={`flex-1 py-1 rounded-md transition-all ${
                  addMode === 'event' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-gray-500'
                }`}
              >
                + Evento
              </button>
              <button
                type="button"
                onClick={() => setAddMode('task')}
                className={`flex-1 py-1 rounded-md transition-all ${
                  addMode === 'task' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-gray-500'
                }`}
              >
                + Tarea para este día
              </button>
            </div>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={addMode === 'event' ? 'Reunión, llamada, entrega...' : 'Tarea con fecha límite...'}
              className="w-full text-xs px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
            />

            {addMode === 'event' && (
              <div className="flex items-center space-x-2">
                <div className="flex items-center space-x-1 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1">
                  <Clock className="w-3 h-3 text-gray-400" />
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="text-[11px] bg-transparent outline-none text-gray-700"
                  />
                </div>
                <div className="flex items-center space-x-1 ml-auto">
                  {(Object.keys(COLOR_STYLES) as CalendarEventColor[]).map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      title={COLOR_STYLES[c].label}
                      className={`w-4 h-4 rounded-full ${COLOR_STYLES[c].dot} transition-transform ${
                        color === c ? 'ring-2 ring-offset-1 ring-gray-400 scale-110' : 'opacity-60 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {addMode === 'event' && workspaceCRMContacts.length > 0 && (
              <select
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="w-full text-[11px] px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg outline-none text-gray-600"
              >
                <option value="">Vincular contacto CRM (opcional)</option>
                {workspaceCRMContacts.map(c => (
                  <option key={c.id} value={c.id}>
                    👤 {c.name}{c.company ? ` — ${c.company}` : ''}
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Nota opcional..."
              className="w-full text-[11px] px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg outline-none focus:bg-white focus:border-indigo-400"
            />

            <button
              type="submit"
              disabled={!title.trim()}
              className="w-full flex items-center justify-center space-x-1.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold rounded-xl transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{addMode === 'event' ? 'Agendar evento' : 'Agregar tarea'}</span>
            </button>
          </form>

          {/* Selected Day Items List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {sortedDayEvents.length === 0 && selectedDayData.followUps.length === 0 && selectedDayData.tasks.length === 0 && (
              <div className="text-center py-10 text-gray-400 text-xs">
                No hay nada agendado para este día.
              </div>
            )}

            {/* Events */}
            {sortedDayEvents.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Eventos</h3>
                {sortedDayEvents.map(ev => {
                  const linkedContact = ev.contactId ? workspaceCRMContacts.find(c => c.id === ev.contactId) : null;
                  return (
                    <div
                      key={ev.id}
                      className={`p-3 rounded-xl bg-white border ${COLOR_STYLES[ev.color].border} flex items-start justify-between group`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center space-x-1.5">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${COLOR_STYLES[ev.color].dot}`} />
                          {ev.time && (
                            <span className="text-[11px] font-bold text-gray-500">{ev.time}</span>
                          )}
                          <p className="text-xs font-semibold text-gray-800 break-words">{ev.title}</p>
                        </div>
                        {linkedContact && (
                          <p className="text-[11px] text-indigo-600 mt-1">
                            👤 {linkedContact.name}{linkedContact.company ? ` (${linkedContact.company})` : ''}
                          </p>
                        )}
                        {ev.notes && <p className="text-[11px] text-gray-500 mt-1 break-words">{ev.notes}</p>}
                      </div>
                      <button
                        onClick={() => deleteCalendarEvent(ev.id)}
                        title="Eliminar evento"
                        className="p-1 text-gray-300 hover:text-red-600 rounded transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* CRM Follow-ups */}
            {selectedDayData.followUps.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-amber-600 flex items-center space-x-1">
                  <Users className="w-3 h-3" />
                  <span>Seguimientos CRM</span>
                </h3>
                {selectedDayData.followUps.map(contact => (
                  <div
                    key={contact.id}
                    className="p-3 rounded-xl bg-amber-50/50 border border-amber-200/80 space-y-2"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-bold text-gray-900">{contact.name}</p>
                        {contact.company && <p className="text-[11px] text-gray-500">{contact.company}</p>}
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-800 font-semibold">
                        {contact.status}
                      </span>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <button
                        onClick={() => logCRMContactToday(contact.id)}
                        className="flex items-center space-x-1 px-2 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-semibold transition-colors"
                      >
                        <Check className="w-3 h-3" />
                        <span>Marcar contactado hoy</span>
                      </button>
                      <button
                        onClick={() => setActiveWorkspaceSection('crm')}
                        className="px-2 py-1 text-[10px] text-indigo-600 hover:underline font-medium"
                      >
                        Abrir CRM
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Tasks */}
            {selectedDayData.tasks.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Tareas</h3>
                {selectedDayData.tasks.map(task => (
                  <div
                    key={task.id}
                    className="p-2.5 rounded-xl bg-white border border-gray-200/80 flex items-start space-x-2"
                  >
                    <button
                      onClick={() => toggleWorkspaceTask(task.id)}
                      className="mt-0.5 text-gray-400 hover:text-indigo-600 shrink-0"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={`text-xs font-medium break-words ${task.completed ? 'line-through text-gray-400' : 'text-gray-800'}`}>
                        {task.title}
                      </p>
                      {task.notes && <p className="text-[11px] text-gray-400 mt-0.5">{task.notes}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
