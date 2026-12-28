import { useState } from 'react';
import { useStore } from '../../store/useStore';
import { PRESET_BLUEPRINTS, type WorkspaceBlueprint } from '../../lib/workspaceBlueprints';
import { generateWorkspaceBlueprintWithAI } from '../../lib/gemini';
import {
  ChevronDown,
  Plus,
  Check,
  Pencil,
  Trash2,
  X,
  Sparkles,
  Loader2
} from 'lucide-react';

const PROJECT_ICONS = ['🏢', '🚀', '💻', '🏪', '💎', '🎨', '🧩', '🌱', '⚡', '📱'];

type StarterOption = 'blank' | 'business' | 'freelancer' | 'agency' | 'ai';

export default function ProjectSwitcher() {
  const {
    projects,
    activeProjectId,
    businessContext,
    setActiveProject,
    createProject,
    renameProject,
    deleteProject
  } = useStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  // Create New Project modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('🚀');
  const [starter, setStarter] = useState<StarterOption>('blank');
  const [aiDesc, setAiDesc] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const activeProject = projects.find(p => p.id === activeProjectId) || projects[0];

  const handleRenameSubmit = (id: string) => {
    if (renameText.trim()) {
      renameProject(id, renameText.trim());
    }
    setRenamingId(null);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    setIsCreating(true);
    try {
      let blueprint: WorkspaceBlueprint | undefined = undefined;
      if (starter === 'business' || starter === 'freelancer' || starter === 'agency') {
        blueprint = PRESET_BLUEPRINTS[starter];
      } else if (starter === 'ai' && aiDesc.trim()) {
        blueprint = await generateWorkspaceBlueprintWithAI(
          `Proyecto "${newName.trim()}": ${aiDesc.trim()}`,
          businessContext
        );
      }

      createProject(newName.trim(), newIcon, blueprint);
      setCreateOpen(false);
      setNewName('');
      setNewIcon('🚀');
      setStarter('blank');
      setAiDesc('');
      setMenuOpen(false);
    } catch (err: any) {
      alert('No se pudo armar con SecretarIA: ' + (err.message || 'Error de conexión'));
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="relative p-3 border-b border-gray-100">
      {/* Switcher Trigger */}
      <button
        onClick={() => setMenuOpen(o => !o)}
        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl bg-gray-50 hover:bg-gray-100 border border-gray-200/80 transition-colors text-left"
      >
        <div className="flex items-center space-x-2.5 min-w-0">
          <span className="text-lg leading-none shrink-0">{activeProject?.icon || '🏢'}</span>
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block leading-none">
              Ofi · Proyecto
            </span>
            <span className="text-sm font-bold text-gray-900 truncate block mt-0.5">
              {activeProject?.name || 'Mi Oficina'}
            </span>
          </div>
        </div>
        <ChevronDown className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown List */}
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
          <div className="absolute left-3 right-3 top-[66px] bg-white border border-gray-200 rounded-2xl shadow-xl p-1.5 z-40 space-y-1">
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center justify-between">
              <span>Tus proyectos ({projects.length})</span>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-0.5">
              {projects.map(project => {
                const isActive = project.id === activeProjectId;
                const isRenaming = renamingId === project.id;

                return (
                  <div
                    key={project.id}
                    onClick={() => {
                      if (!isRenaming) {
                        setActiveProject(project.id);
                        setMenuOpen(false);
                      }
                    }}
                    className={`group flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                      isActive ? 'bg-indigo-50 text-indigo-900' : 'hover:bg-gray-100 text-gray-700'
                    }`}
                  >
                    <div className="flex items-center space-x-2 min-w-0 flex-1 mr-1">
                      <span className="text-base shrink-0">{project.icon || '🏢'}</span>
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameText}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameText(e.target.value)}
                          onBlur={() => handleRenameSubmit(project.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameSubmit(project.id);
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          className="w-full text-xs bg-white border border-indigo-400 rounded px-1.5 py-0.5 outline-none text-gray-900"
                        />
                      ) : (
                        <span className="text-xs font-semibold truncate">{project.name}</span>
                      )}
                    </div>

                    {!isRenaming && (
                      <div className="flex items-center space-x-0.5 shrink-0">
                        <button
                          title="Renombrar proyecto"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRenamingId(project.id);
                            setRenameText(project.name);
                          }}
                          className="p-1 text-gray-400 hover:text-indigo-600 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        {projects.length > 1 && (
                          <button
                            title="Eliminar proyecto"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm(`¿Eliminar el proyecto "${project.name}" y todos sus documentos, tareas y contactos?`)) {
                                deleteProject(project.id);
                              }
                            }}
                            className="p-1 text-gray-400 hover:text-red-600 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                        {isActive && <Check className="w-3.5 h-3.5 text-indigo-600 ml-0.5" />}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="border-t border-gray-100 pt-1">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setCreateOpen(true);
                }}
                className="w-full flex items-center space-x-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-indigo-700 hover:bg-indigo-50 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Crear nuevo proyecto</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Create New Project Modal */}
      {createOpen && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-2xs flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleCreateProject}
            className="bg-white rounded-3xl max-w-md w-full border border-gray-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-gray-900">Crear nuevo proyecto</h3>
                <p className="text-[11px] text-gray-500">
                  Tendrá su propia oficina aislada: docs, tareas, calendario, CRM y contexto de SecretarIA.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Name */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Nombre del proyecto / empresa *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej: Wepi, SaaS, Agencia, Personal..."
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-500 text-sm font-medium"
                />
              </div>

              {/* Icon Picker */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1.5">Ícono</label>
                <div className="flex flex-wrap gap-1.5">
                  {PROJECT_ICONS.map(em => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setNewIcon(em)}
                      className={`w-8 h-8 rounded-xl text-base flex items-center justify-center border transition-all ${
                        newIcon === em
                          ? 'border-indigo-500 bg-indigo-50 scale-105'
                          : 'border-gray-200 bg-white hover:bg-gray-50'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              {/* Starting Blueprint */}
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1.5">¿Cómo quieres iniciarlo?</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'blank', label: 'En blanco', sub: 'Limpio · 0 tokens' },
                    { id: 'business', label: 'Negocio / PyME', sub: 'Áreas + CRM · 0 tokens' },
                    { id: 'freelancer', label: 'Independiente', sub: 'Clientes + Cobros · 0 tokens' },
                    { id: 'agency', label: 'Agencia / Creador', sub: 'Marcas + Contenido' }
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStarter(opt.id as StarterOption)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        starter === opt.id
                          ? 'border-indigo-500 bg-indigo-50/70 text-indigo-900'
                          : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                      }`}
                    >
                      <span className="font-bold block text-xs">{opt.label}</span>
                      <span className="text-[10px] text-gray-500">{opt.sub}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setStarter('ai')}
                  className={`w-full mt-2 p-2.5 rounded-xl border text-left flex items-center justify-between transition-all ${
                    starter === 'ai'
                      ? 'border-indigo-500 bg-indigo-50/70 text-indigo-900'
                      : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  <span className="flex items-center space-x-1.5 font-bold text-xs">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Armar a medida con SecretarIA</span>
                  </span>
                  <span className="text-[10px] text-indigo-600 font-semibold">1 llamada</span>
                </button>

                {starter === 'ai' && (
                  <textarea
                    rows={2}
                    value={aiDesc}
                    onChange={(e) => setAiDesc(e.target.value)}
                    placeholder="Describe en 1 frase de qué trata este proyecto y qué necesitas organizar..."
                    className="w-full mt-2 p-2.5 bg-gray-50 border border-indigo-200 rounded-xl text-xs outline-none focus:bg-white focus:border-indigo-500 resize-none"
                  />
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-gray-100 bg-gray-50/60 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3.5 py-1.5 text-xs text-gray-500 hover:text-gray-700 font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!newName.trim() || isCreating || (starter === 'ai' && !aiDesc.trim())}
                className="flex items-center space-x-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-xs font-semibold shadow-2xs"
              >
                {isCreating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Armando...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Crear y abrir</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
