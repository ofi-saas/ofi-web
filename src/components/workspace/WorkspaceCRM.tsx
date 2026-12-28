import { useMemo, useState } from 'react';
import { useStore } from '../../store/useStore';
import type { CRMContact, CRMFieldDefinition, CRMFieldType } from '../../store/useStore';
import {
  Users,
  Plus,
  Settings2,
  Search,
  Phone,
  Mail,
  Calendar,
  Check,
  Pencil,
  Trash2,
  X,
  Eye,
  EyeOff,
  ExternalLink
} from 'lucide-react';

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(2)}`;
}

function daysSince(iso?: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Ayer';
  if (diff > 1) return `Hace ${diff}d`;
  return `En ${Math.abs(diff)}d`;
}

const STATUS_COLORS = [
  'bg-indigo-50 text-indigo-700 border-indigo-200',
  'bg-sky-50 text-sky-700 border-sky-200',
  'bg-amber-50 text-amber-800 border-amber-200',
  'bg-emerald-50 text-emerald-700 border-emerald-200',
  'bg-gray-100 text-gray-600 border-gray-200',
  'bg-rose-50 text-rose-700 border-rose-200',
  'bg-purple-50 text-purple-700 border-purple-200'
];

function getStatusBadgeClass(status: string, allStatuses: string[]): string {
  const idx = allStatuses.indexOf(status);
  return STATUS_COLORS[(idx >= 0 ? idx : 0) % STATUS_COLORS.length];
}

export default function WorkspaceCRM() {
  const {
    activeProjectId,
    workspaceCRMContacts: allWorkspaceCRMContacts,
    workspaceCRMConfig,
    workspaceSettings,
    addCRMContact,
    updateCRMContact,
    deleteCRMContact,
    logCRMContactToday,
    updateCRMConfig
  } = useStore();

  const workspaceCRMContacts = allWorkspaceCRMContacts.filter(c => (c.projectId || 'default') === activeProjectId);

  const todayIso = getTodayIso();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'followUp' | 'lastContact' | 'name'>('updated');

  // Contact Add/Edit Modal state
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formCompany, setFormCompany] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formStatus, setFormStatus] = useState(workspaceCRMConfig.statuses[0] || 'Lead');
  const [formLastContact, setFormLastContact] = useState('');
  const [formNextFollowUp, setFormNextFollowUp] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formCustomValues, setFormCustomValues] = useState<Record<string, string>>({});

  // CRM Config Modal state
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [newStatusName, setNewStatusName] = useState('');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<CRMFieldType>('text');
  const [newFieldShowInTable, setNewFieldShowInTable] = useState(true);

  const visibleCustomFields = workspaceCRMConfig.customFields.filter(f => f.showInTable);

  const openNewContactModal = () => {
    setEditingContactId(null);
    setFormName('');
    setFormCompany('');
    setFormPhone('');
    setFormEmail('');
    setFormStatus(workspaceCRMConfig.statuses[0] || 'Lead');
    setFormLastContact(todayIso);
    setFormNextFollowUp('');
    setFormNotes('');
    setFormCustomValues({});
    setContactModalOpen(true);
  };

  const openEditContactModal = (contact: CRMContact) => {
    setEditingContactId(contact.id);
    setFormName(contact.name);
    setFormCompany(contact.company || '');
    setFormPhone(contact.phone || '');
    setFormEmail(contact.email || '');
    setFormStatus(contact.status);
    setFormLastContact(contact.lastContactDate || '');
    setFormNextFollowUp(contact.nextFollowUpDate || '');
    setFormNotes(contact.notes || '');
    setFormCustomValues({ ...(contact.customValues || {}) });
    setContactModalOpen(true);
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const payload = {
      name: formName.trim(),
      company: formCompany.trim() || undefined,
      phone: formPhone.trim() || undefined,
      email: formEmail.trim() || undefined,
      status: formStatus,
      lastContactDate: formLastContact || null,
      nextFollowUpDate: formNextFollowUp || null,
      notes: formNotes.trim() || undefined,
      customValues: formCustomValues
    };

    if (editingContactId) {
      updateCRMContact(editingContactId, payload);
    } else {
      addCRMContact(payload);
    }

    setContactModalOpen(false);
  };

  const handleAddStatus = () => {
    const clean = newStatusName.trim();
    if (!clean || workspaceCRMConfig.statuses.includes(clean)) return;
    updateCRMConfig({
      ...workspaceCRMConfig,
      statuses: [...workspaceCRMConfig.statuses, clean]
    });
    setNewStatusName('');
  };

  const handleRemoveStatus = (status: string) => {
    if (workspaceCRMConfig.statuses.length <= 1) return;
    updateCRMConfig({
      ...workspaceCRMConfig,
      statuses: workspaceCRMConfig.statuses.filter(s => s !== status)
    });
  };

  const handleAddCustomField = () => {
    const clean = newFieldLabel.trim();
    if (!clean) return;
    const field: CRMFieldDefinition = {
      id: 'cf-' + Date.now().toString(36) + Math.random().toString(36).substring(2, 5),
      label: clean,
      type: newFieldType,
      showInTable: newFieldShowInTable
    };
    updateCRMConfig({
      ...workspaceCRMConfig,
      customFields: [...workspaceCRMConfig.customFields, field]
    });
    setNewFieldLabel('');
    setNewFieldType('text');
    setNewFieldShowInTable(true);
  };

  const handleToggleFieldVisibility = (fieldId: string) => {
    updateCRMConfig({
      ...workspaceCRMConfig,
      customFields: workspaceCRMConfig.customFields.map(f =>
        f.id === fieldId ? { ...f, showInTable: !f.showInTable } : f
      )
    });
  };

  const handleRemoveCustomField = (fieldId: string) => {
    updateCRMConfig({
      ...workspaceCRMConfig,
      customFields: workspaceCRMConfig.customFields.filter(f => f.id !== fieldId)
    });
  };

  const followUpsDueCount = useMemo(
    () => workspaceCRMContacts.filter(c => c.nextFollowUpDate && c.nextFollowUpDate <= todayIso).length,
    [workspaceCRMContacts, todayIso]
  );

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspaceCRMContacts
      .filter(c => {
        if (statusFilter !== 'all' && c.status !== statusFilter) return false;
        if (!q) return true;
        const customMatch = Object.values(c.customValues || {}).some(v => v && v.toLowerCase().includes(q));
        return (
          c.name.toLowerCase().includes(q) ||
          (c.company && c.company.toLowerCase().includes(q)) ||
          (c.phone && c.phone.toLowerCase().includes(q)) ||
          (c.email && c.email.toLowerCase().includes(q)) ||
          (c.notes && c.notes.toLowerCase().includes(q)) ||
          customMatch
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'followUp') {
          return (a.nextFollowUpDate || '9999-99-99').localeCompare(b.nextFollowUpDate || '9999-99-99');
        }
        if (sortBy === 'lastContact') {
          return (b.lastContactDate || '').localeCompare(a.lastContactDate || '');
        }
        return b.updatedAt - a.updatedAt;
      });
  }, [workspaceCRMContacts, search, statusFilter, sortBy]);

  return (
    <div className="flex-1 flex flex-col h-full bg-white overflow-hidden">
      {/* Top Bar */}
      <div className="h-12 border-b border-gray-100 flex items-center justify-between px-6 shrink-0 text-xs text-gray-500">
        <div className="flex items-center space-x-2">
          <span className="text-gray-400">Workspace</span>
          <span className="text-gray-300">/</span>
          <span className="text-gray-800 font-semibold flex items-center space-x-1.5">
            <Users className="w-3.5 h-3.5 text-indigo-600" />
            <span>CRM · {workspaceSettings.crmEntityLabel}</span>
          </span>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setConfigModalOpen(true)}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition-colors"
            title="Configurar campos personalizados y estados del CRM"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Configurar CRM</span>
          </button>
          <button
            onClick={openNewContactModal}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition-colors shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo Contacto</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        {/* Header & Mini Stats */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">CRM</h1>
            <p className="text-xs text-gray-500 mt-1">
              Gestiona tus clientes, prospectos, último contacto y seguimientos. Los próximos seguimientos aparecen automáticamente en el Calendario.
            </p>
          </div>
          <div className="flex items-center space-x-3">
            <div className="px-3 py-2 bg-gray-50 border border-gray-200/80 rounded-xl text-center">
              <span className="text-lg font-bold text-gray-900 block leading-none">{workspaceCRMContacts.length}</span>
              <span className="text-[10px] text-gray-400 font-semibold uppercase">Contactos</span>
            </div>
            <div className={`px-3 py-2 border rounded-xl text-center ${followUpsDueCount > 0 ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-200/80'}`}>
              <span className={`text-lg font-bold block leading-none ${followUpsDueCount > 0 ? 'text-amber-700' : 'text-gray-900'}`}>
                {followUpsDueCount}
              </span>
              <span className="text-[10px] text-gray-500 font-semibold uppercase">Seguimientos hoy</span>
            </div>
          </div>
        </div>

        {/* Search, Status Filter & Sort */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar contacto, empresa, teléfono o campo..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                statusFilter === 'all' ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Todos
            </button>
            {workspaceCRMConfig.statuses.map(st => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  statusFilter === st ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {st}
              </button>
            ))}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="text-xs bg-white border border-gray-200 rounded-lg px-2 py-1 text-gray-600 outline-none ml-1 cursor-pointer"
            >
              <option value="updated">Orden: Recientes</option>
              <option value="followUp">Orden: Próximo seguimiento</option>
              <option value="lastContact">Orden: Último contacto</option>
              <option value="name">Orden: Nombre A-Z</option>
            </select>
          </div>
        </div>

        {/* Table / Empty State */}
        {filteredContacts.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-gray-200 rounded-2xl bg-gray-50/40">
            <Users className="w-9 h-9 text-gray-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-600">
              {workspaceCRMContacts.length === 0
                ? 'Todavía no cargaste contactos en tu CRM.'
                : 'No hay contactos que coincidan con el filtro.'}
            </p>
            <p className="text-xs text-gray-400 mt-1 mb-4">
              Puedes añadir contactos ahora y personalizar columnas o etapas desde "Configurar CRM".
            </p>
            {workspaceCRMContacts.length === 0 && (
              <button
                onClick={openNewContactModal}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Añadir primer contacto</span>
              </button>
            )}
          </div>
        ) : (
          <div className="border border-gray-200/90 rounded-2xl overflow-x-auto bg-white shadow-2xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/80 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Contacto</th>
                  <th className="py-3 px-3">Estado</th>
                  <th className="py-3 px-3">Último contacto</th>
                  <th className="py-3 px-3">Próx. seguimiento</th>
                  {visibleCustomFields.map(field => (
                    <th key={field.id} className="py-3 px-3">{field.label}</th>
                  ))}
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredContacts.map(contact => {
                  const sinceLabel = daysSince(contact.lastContactDate);
                  const followUpOverdue = contact.nextFollowUpDate && contact.nextFollowUpDate < todayIso;
                  const followUpToday = contact.nextFollowUpDate === todayIso;

                  return (
                    <tr key={contact.id} className="hover:bg-gray-50/70 transition-colors group">
                      {/* Name, company, phone/email */}
                      <td className="py-3 px-4 min-w-[200px]">
                        <button
                          onClick={() => openEditContactModal(contact)}
                          className="text-left group/name"
                        >
                          <p className="font-bold text-gray-900 group-hover/name:text-indigo-600 transition-colors">
                            {contact.name}
                          </p>
                          {contact.company && (
                            <p className="text-[11px] text-gray-500">{contact.company}</p>
                          )}
                        </button>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-gray-400">
                          {contact.phone && (
                            <span className="inline-flex items-center space-x-1">
                              <Phone className="w-3 h-3" />
                              <span>{contact.phone}</span>
                            </span>
                          )}
                          {contact.email && (
                            <span className="inline-flex items-center space-x-1">
                              <Mail className="w-3 h-3" />
                              <span className="truncate max-w-[160px]">{contact.email}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Inline status selector */}
                      <td className="py-3 px-3">
                        <select
                          value={contact.status}
                          onChange={(e) => updateCRMContact(contact.id, { status: e.target.value })}
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border outline-none cursor-pointer ${getStatusBadgeClass(contact.status, workspaceCRMConfig.statuses)}`}
                        >
                          {!workspaceCRMConfig.statuses.includes(contact.status) && (
                            <option value={contact.status}>{contact.status}</option>
                          )}
                          {workspaceCRMConfig.statuses.map(st => (
                            <option key={st} value={st} className="bg-white text-gray-800">{st}</option>
                          ))}
                        </select>
                      </td>

                      {/* Last Contact + 1-click "Hoy" */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center space-x-2">
                          <div>
                            <span className="font-medium text-gray-700 block">
                              {formatShortDate(contact.lastContactDate)}
                            </span>
                            {sinceLabel && (
                              <span className="text-[10px] text-gray-400">{sinceLabel}</span>
                            )}
                          </div>
                          {contact.lastContactDate !== todayIso && (
                            <button
                              onClick={() => logCRMContactToday(contact.id)}
                              title="Registrar que lo contactaste hoy"
                              className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-md opacity-80 group-hover:opacity-100 transition-opacity"
                            >
                              Hoy
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Next Follow-up */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {contact.nextFollowUpDate ? (
                          <span
                            className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                              followUpOverdue
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : followUpToday
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            }`}
                          >
                            <Calendar className="w-3 h-3" />
                            <span>{followUpToday ? 'Hoy' : formatShortDate(contact.nextFollowUpDate)}</span>
                          </span>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>

                      {/* Dynamic Custom Fields */}
                      {visibleCustomFields.map(field => {
                        const val = contact.customValues?.[field.id] || '';
                        return (
                          <td key={field.id} className="py-3 px-3 max-w-[180px] truncate text-gray-600">
                            {!val ? (
                              <span className="text-gray-300">—</span>
                            ) : field.type === 'url' ? (
                              <a
                                href={val.startsWith('http') ? val : `https://${val}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center space-x-1 text-indigo-600 hover:underline"
                              >
                                <span className="truncate max-w-[140px]">{val}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : field.type === 'date' ? (
                              formatShortDate(val)
                            ) : (
                              val
                            )}
                          </td>
                        );
                      })}

                      {/* Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center space-x-1">
                          <button
                            onClick={() => openEditContactModal(contact)}
                            title="Editar contacto"
                            className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`¿Eliminar a "${contact.name}" del CRM?`)) {
                                deleteCRMContact(contact.id);
                              }
                            }}
                            title="Eliminar contacto"
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Contact Modal */}
      {contactModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveContact}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col border border-gray-200 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h3 className="font-bold text-gray-900 text-sm">
                {editingContactId ? 'Editar Contacto' : 'Nuevo Contacto'}
              </h3>
              <button type="button" onClick={() => setContactModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-600 mb-1">Nombre *</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ej: Martín Pérez"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-600 mb-1">Empresa / Comercio</label>
                  <input
                    type="text"
                    value={formCompany}
                    onChange={(e) => setFormCompany(e.target.value)}
                    placeholder="Ej: Supermercado Ideal"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-600 mb-1">Teléfono / WhatsApp</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="+54 9 ..."
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-600 mb-1">Email</label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="contacto@empresa.com"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">Estado</label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
                >
                  {workspaceCRMConfig.statuses.map(st => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-gray-600">Último contacto</label>
                    <button
                      type="button"
                      onClick={() => setFormLastContact(todayIso)}
                      className="text-[10px] text-indigo-600 hover:underline font-semibold"
                    >
                      Hoy
                    </button>
                  </div>
                  <input
                    type="date"
                    value={formLastContact}
                    onChange={(e) => setFormLastContact(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-gray-600">Próximo seguimiento</label>
                    <div className="space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setFormNextFollowUp(addDaysIso(3))}
                        className="text-[10px] text-indigo-600 hover:underline font-semibold"
                      >
                        +3d
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormNextFollowUp(addDaysIso(7))}
                        className="text-[10px] text-indigo-600 hover:underline font-semibold"
                      >
                        +7d
                      </button>
                    </div>
                  </div>
                  <input
                    type="date"
                    value={formNextFollowUp}
                    onChange={(e) => setFormNextFollowUp(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
                  />
                </div>
              </div>

              {/* Configurable Custom Fields */}
              {workspaceCRMConfig.customFields.length > 0 && (
                <div className="pt-2 border-t border-gray-100 space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Campos personalizados
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {workspaceCRMConfig.customFields.map(field => (
                      <div key={field.id}>
                        <label className="block text-[11px] font-semibold text-gray-600 mb-1">{field.label}</label>
                        <input
                          type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                          value={formCustomValues[field.id] || ''}
                          onChange={(e) =>
                            setFormCustomValues(prev => ({ ...prev, [field.id]: e.target.value }))
                          }
                          placeholder={field.type === 'url' ? 'https://...' : `${field.label}...`}
                          className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">Notas</label>
                <textarea
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Resumen de conversaciones, acuerdos, preferencias..."
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400 resize-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-gray-100 flex justify-end space-x-2 bg-gray-50/60">
              <button
                type="button"
                onClick={() => setContactModalOpen(false)}
                className="px-3.5 py-1.5 text-xs text-gray-500 hover:text-gray-700 font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex items-center space-x-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-2xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{editingContactId ? 'Guardar cambios' : 'Crear contacto'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Configure CRM Modal (Custom Statuses & Custom Fields) */}
      {configModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[88vh] flex flex-col border border-gray-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div className="flex items-center space-x-2">
                <Settings2 className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-gray-900 text-sm">Configurar CRM</h3>
              </div>
              <button onClick={() => setConfigModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-6 text-xs">
              {/* 1. Custom Statuses */}
              <div className="space-y-2.5">
                <div>
                  <h4 className="font-bold text-gray-800">Estados / Etapas</h4>
                  <p className="text-[11px] text-gray-400">Personaliza las etapas de tu proceso comercial.</p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {workspaceCRMConfig.statuses.map(st => (
                    <span
                      key={st}
                      className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${getStatusBadgeClass(st, workspaceCRMConfig.statuses)}`}
                    >
                      <span>{st}</span>
                      {workspaceCRMConfig.statuses.length > 1 && (
                        <button
                          onClick={() => handleRemoveStatus(st)}
                          className="hover:text-red-600 ml-0.5"
                          title="Eliminar estado"
                        >
                          &times;
                        </button>
                      )}
                    </span>
                  ))}
                </div>

                <div className="flex space-x-2">
                  <input
                    type="text"
                    value={newStatusName}
                    onChange={(e) => setNewStatusName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddStatus();
                      }
                    }}
                    placeholder="Nueva etapa (Ej: Propuesta enviada)..."
                    className="flex-1 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
                  />
                  <button
                    onClick={handleAddStatus}
                    disabled={!newStatusName.trim()}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl font-semibold"
                  >
                    Añadir
                  </button>
                </div>
              </div>

              {/* 2. Custom Fields */}
              <div className="pt-4 border-t border-gray-100 space-y-3">
                <div>
                  <h4 className="font-bold text-gray-800">Campos personalizados</h4>
                  <p className="text-[11px] text-gray-400">
                    Agrega columnas propias como Instagram, Rubro, Presupuesto, Ciudad o Fecha de contrato.
                  </p>
                </div>

                <div className="space-y-1.5">
                  {workspaceCRMConfig.customFields.length === 0 ? (
                    <p className="text-[11px] text-gray-400 italic">No hay campos personalizados aún.</p>
                  ) : (
                    workspaceCRMConfig.customFields.map(field => (
                      <div
                        key={field.id}
                        className="flex items-center justify-between px-3 py-2 bg-gray-50 border border-gray-200/80 rounded-xl"
                      >
                        <div>
                          <span className="font-semibold text-gray-800">{field.label}</span>
                          <span className="ml-2 text-[10px] uppercase font-mono text-gray-400 bg-white px-1.5 py-0.5 rounded border border-gray-200">
                            {field.type}
                          </span>
                        </div>
                        <div className="flex items-center space-x-1">
                          <button
                            onClick={() => handleToggleFieldVisibility(field.id)}
                            title={field.showInTable ? 'Ocultar columna en la tabla' : 'Mostrar columna en la tabla'}
                            className={`p-1 rounded-lg transition-colors ${
                              field.showInTable ? 'text-indigo-600 bg-indigo-50' : 'text-gray-400 hover:bg-gray-200'
                            }`}
                          >
                            {field.showInTable ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => handleRemoveCustomField(field.id)}
                            title="Eliminar campo"
                            className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Add New Custom Field */}
                <div className="p-3 bg-gray-50/90 border border-gray-200 rounded-xl space-y-2">
                  <div className="flex space-x-2">
                    <input
                      type="text"
                      value={newFieldLabel}
                      onChange={(e) => setNewFieldLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomField();
                        }
                      }}
                      placeholder="Nombre del campo (Ej: Instagram, Presupuesto)..."
                      className="flex-1 px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg outline-none focus:border-indigo-400"
                    />
                    <select
                      value={newFieldType}
                      onChange={(e) => setNewFieldType(e.target.value as CRMFieldType)}
                      className="px-2 py-1.5 bg-white border border-gray-200 rounded-lg outline-none text-gray-700"
                    >
                      <option value="text">Texto</option>
                      <option value="number">Número</option>
                      <option value="date">Fecha</option>
                      <option value="url">Enlace</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center space-x-1.5 text-[11px] text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newFieldShowInTable}
                        onChange={(e) => setNewFieldShowInTable(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                      <span>Mostrar como columna en la tabla</span>
                    </label>
                    <button
                      onClick={handleAddCustomField}
                      disabled={!newFieldLabel.trim()}
                      className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-lg font-semibold"
                    >
                      + Agregar campo
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-gray-100 flex justify-end bg-gray-50/60">
              <button
                onClick={() => setConfigModalOpen(false)}
                className="px-4 py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-xl text-xs font-semibold"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
