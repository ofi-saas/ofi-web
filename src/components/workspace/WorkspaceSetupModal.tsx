import { useState } from 'react';
import { useStore } from '../../store/useStore';
import {
  PRESET_BLUEPRINTS,
  buildHoldingBlueprint,
  type WorkspaceBlueprint,
  type WorkspaceToolId
} from '../../lib/workspaceBlueprints';
import { generateWorkspaceBlueprintWithAI } from '../../lib/gemini';
import {
  X,
  Sliders,
  Sparkles,
  Check,
  Loader2,
  Sun,
  CheckSquare,
  Calendar,
  Users,
  Bot,
  Folder,
  ArrowLeft
} from 'lucide-react';

const TOOL_OPTIONS: { id: WorkspaceToolId; label: string; desc: string; icon: any }[] = [
  { id: 'today', label: 'Hoy (Enfoque diario)', desc: 'Resumen de tareas, agenda y seguimientos del día.', icon: Sun },
  { id: 'tasks', label: 'Tareas', desc: 'Lista rápida con prioridades, fechas y proyectos.', icon: CheckSquare },
  { id: 'calendar', label: 'Calendario', desc: 'Vista mensual unificada de eventos, tareas y CRM.', icon: Calendar },
  { id: 'crm', label: 'CRM configurable', desc: 'Contactos, último contacto, seguimientos y campos propios.', icon: Users }
];

export default function WorkspaceSetupModal({ onClose }: { onClose: () => void }) {
  const {
    workspaceSettings,
    businessContext,
    updateWorkspaceSettings,
    applyWorkspaceBlueprint
  } = useStore();

  const [activeTab, setActiveTab] = useState<'blueprints' | 'tools'>('blueprints');
  const [holdingProjectsInput, setHoldingProjectsInput] = useState('');
  const [aiDescription, setAiDescription] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const [previewBlueprint, setPreviewBlueprint] = useState<WorkspaceBlueprint | null>(null);
  const [applyMode, setApplyMode] = useState<'merge' | 'replace'>('merge');

  const toggleTool = (toolId: WorkspaceToolId) => {
    const exists = workspaceSettings.enabledTools.includes(toolId);
    const nextTools = exists
      ? workspaceSettings.enabledTools.filter(t => t !== toolId)
      : [...workspaceSettings.enabledTools, toolId];
    updateWorkspaceSettings({ enabledTools: nextTools });
  };

  const handleSelectPreset = (key: keyof typeof PRESET_BLUEPRINTS) => {
    if (key === 'holding' && holdingProjectsInput.trim()) {
      const names = holdingProjectsInput.split(',').map(s => s.trim()).filter(Boolean);
      setPreviewBlueprint(buildHoldingBlueprint(names));
    } else {
      setPreviewBlueprint(PRESET_BLUEPRINTS[key]);
    }
  };

  const handleGenerateWithAI = async () => {
    if (!aiDescription.trim()) return;
    setIsGenerating(true);
    try {
      const bp = await generateWorkspaceBlueprintWithAI(aiDescription.trim(), businessContext);
      setPreviewBlueprint(bp);
    } catch (err: any) {
      alert('No se pudo generar la propuesta con IA: ' + (err.message || 'Error de conexión'));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleConfirmApply = () => {
    if (!previewBlueprint) return;
    applyWorkspaceBlueprint(previewBlueprint, applyMode);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/45 backdrop-blur-2xs flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-gray-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-gray-900">Personalizar Oficina Virtual</h2>
            <p className="text-xs text-gray-500">
              Adapta Ofi a tu forma de trabajar (los perfiles base son 100% gratis / 0 tokens).
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        {!previewBlueprint && (
          <div className="px-6 pt-3 border-b border-gray-100 flex space-x-2 text-xs font-semibold">
            <button
              onClick={() => setActiveTab('blueprints')}
              className={`pb-2.5 px-2 border-b-2 transition-colors flex items-center space-x-1.5 ${
                activeTab === 'blueprints'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Armar por Perfil o IA</span>
            </button>
            <button
              onClick={() => setActiveTab('tools')}
              className={`pb-2.5 px-2 border-b-2 transition-colors flex items-center space-x-1.5 ${
                activeTab === 'tools'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Herramientas visibles</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {previewBlueprint ? (
            /* Blueprint Preview Screen */
            <div className="space-y-4">
              <button
                onClick={() => setPreviewBlueprint(null)}
                className="inline-flex items-center space-x-1 text-gray-500 hover:text-gray-800 font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver a elegir</span>
              </button>

              <div className="p-4 bg-indigo-50/60 border border-indigo-200/80 rounded-2xl flex items-start space-x-3">
                <span className="text-3xl">{previewBlueprint.icon || '🏢'}</span>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">{previewBlueprint.profileLabel}</h3>
                  <p className="text-xs text-gray-600 mt-0.5">{previewBlueprint.description}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Folders Preview */}
                <div className="p-4 bg-gray-50 border border-gray-200/80 rounded-2xl space-y-2">
                  <h4 className="font-bold text-gray-700 flex items-center space-x-1.5">
                    <Folder className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Carpetas y proyectos ({previewBlueprint.folders.length})</span>
                  </h4>
                  <ul className="space-y-1 text-[11px] text-gray-600">
                    {previewBlueprint.folders.map((f, i) => (
                      <li key={i} className={f.parentName ? 'pl-4 text-gray-500' : 'font-medium text-gray-800'}>
                        {f.parentName ? '↳ ' : ''}{f.icon} {f.name}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* CRM Config Preview */}
                <div className="p-4 bg-gray-50 border border-gray-200/80 rounded-2xl space-y-2">
                  <h4 className="font-bold text-gray-700 flex items-center space-x-1.5">
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    <span>CRM · {previewBlueprint.crmEntityLabel}</span>
                  </h4>
                  <div className="flex flex-wrap gap-1">
                    {previewBlueprint.crmConfig.statuses.map(st => (
                      <span key={st} className="px-2 py-0.5 bg-white border border-gray-200 rounded-full text-[10px] font-medium text-gray-700">
                        {st}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-gray-500 pt-1">
                    Campos: {previewBlueprint.crmConfig.customFields.map(c => c.label).join(', ') || 'Estándar'}
                  </p>
                </div>
              </div>

              {/* Starter Tasks Preview */}
              {previewBlueprint.starterTasks.length > 0 && (
                <div className="p-4 bg-gray-50 border border-gray-200/80 rounded-2xl space-y-1.5">
                  <h4 className="font-bold text-gray-700">Primeras tareas sugeridas</h4>
                  <ul className="space-y-1 text-[11px] text-gray-600">
                    {previewBlueprint.starterTasks.map((t, i) => (
                      <li key={i}>• {t.title}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Apply Mode Choice (Safe merge by default!) */}
              <div className="p-4 bg-white border border-gray-200 rounded-2xl space-y-2">
                <p className="font-bold text-gray-800">¿Cómo quieres aplicarlo?</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setApplyMode('merge')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      applyMode === 'merge'
                        ? 'border-indigo-500 bg-indigo-50/60 text-indigo-900'
                        : 'border-gray-200 hover:bg-gray-50 text-gray-600'
                    }`}
                  >
                    <p className="font-bold text-xs">Sumar a mi oficina actual (Recomendado)</p>
                    <p className="text-[11px] opacity-80 mt-0.5">Agrega lo nuevo sin borrar tus carpetas ni documentos existentes.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setApplyMode('replace')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      applyMode === 'replace'
                        ? 'border-rose-400 bg-rose-50/50 text-rose-900'
                        : 'border-gray-200 hover:bg-gray-50 text-gray-600'
                    }`}
                  >
                    <p className="font-bold text-xs">Empezar estructura limpia</p>
                    <p className="text-[11px] opacity-80 mt-0.5">Reemplaza carpetas, tareas y etapas del CRM por este perfil.</p>
                  </button>
                </div>
              </div>
            </div>
          ) : activeTab === 'blueprints' ? (
            /* Tab 1: Presets (0 Tokens) + AI Customizer (1 call) */
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-bold text-gray-800">Perfiles listos para usar</h3>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Instantáneo · 0 tokens
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(Object.keys(PRESET_BLUEPRINTS) as Array<keyof typeof PRESET_BLUEPRINTS>).map(key => {
                    const bp = PRESET_BLUEPRINTS[key];
                    const isCurrent = workspaceSettings.profileType === bp.profileType;
                    return (
                      <div
                        key={key}
                        className={`p-4 rounded-2xl border transition-all flex flex-col justify-between space-y-3 ${
                          isCurrent ? 'border-indigo-300 bg-indigo-50/30' : 'border-gray-200 bg-white hover:border-indigo-300'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-2xl">{bp.icon}</span>
                            {isCurrent && (
                              <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                                Activo
                              </span>
                            )}
                          </div>
                          <h4 className="font-bold text-gray-900 text-sm mt-2">{bp.profileLabel}</h4>
                          <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">{bp.description}</p>
                        </div>

                        {key === 'holding' && (
                          <input
                            type="text"
                            value={holdingProjectsInput}
                            onChange={(e) => setHoldingProjectsInput(e.target.value)}
                            placeholder="Tus proyectos (ej: WEPI, Agencia, Inmuebles)"
                            className="w-full px-2.5 py-1.5 text-[11px] bg-gray-50 border border-gray-200 rounded-lg outline-none focus:bg-white focus:border-indigo-400"
                          />
                        )}

                        <button
                          onClick={() => handleSelectPreset(key)}
                          className="w-full py-1.5 bg-gray-900 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold transition-colors"
                        >
                          Ver propuesta
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Optional 1-call AI Architect */}
              <div className="p-4 bg-indigo-50/50 border border-indigo-200/80 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-indigo-950 flex items-center space-x-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <span>Armar a medida con SecretarIA</span>
                  </h3>
                  <span className="text-[10px] text-indigo-600 font-semibold">1 sola llamada (~$0.0002)</span>
                </div>
                <p className="text-[11px] text-indigo-900/70">
                  Cuéntale en 1 o 2 frases cómo trabajas (tus proyectos, clientes o equipo) y armará las carpetas, etapas de CRM y tareas iniciales por ti.
                </p>
                <textarea
                  rows={2}
                  value={aiDescription}
                  onChange={(e) => setAiDescription(e.target.value)}
                  placeholder="Ej: Tengo un holding con 2 negocios (delivery WEPI y una agencia de contenido) y quiero controlar clientes, reuniones y proyectos separados..."
                  className="w-full p-3 bg-white border border-indigo-200 rounded-xl text-xs text-gray-800 outline-none focus:border-indigo-500 resize-none"
                />
                <div className="flex justify-end">
                  <button
                    onClick={handleGenerateWithAI}
                    disabled={!aiDescription.trim() || isGenerating}
                    className="inline-flex items-center space-x-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-xs font-semibold shadow-2xs transition-colors"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Diseñando oficina...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Generar propuesta con IA</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Tab 2: Tools Visibility Toggles (0 tokens) */
            <div className="space-y-4">
              <p className="text-gray-500">
                Activa o desactiva módulos en el menú lateral según lo que realmente uses. Tus datos nunca se pierden al ocultar una herramienta.
              </p>

              <div className="space-y-2">
                {TOOL_OPTIONS.map(tool => {
                  const Icon = tool.icon;
                  const enabled = workspaceSettings.enabledTools.includes(tool.id);
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => toggleTool(tool.id)}
                      className={`w-full flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all ${
                        enabled ? 'border-indigo-300 bg-indigo-50/40' : 'border-gray-200 bg-white hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        <div className={`p-2 rounded-xl ${enabled ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-400'}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-bold text-gray-900">{tool.label}</p>
                          <p className="text-[11px] text-gray-500">{tool.desc}</p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          enabled ? 'bg-indigo-600 text-white' : 'bg-gray-200 text-gray-500'
                        }`}
                      >
                        {enabled ? 'Activo' : 'Oculto'}
                      </span>
                    </button>
                  );
                })}

                {/* Operation / Secretary toggle */}
                <button
                  type="button"
                  onClick={() => updateWorkspaceSettings({ showOperationMode: !workspaceSettings.showOperationMode })}
                  className={`w-full flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all ${
                    workspaceSettings.showOperationMode ? 'border-indigo-300 bg-indigo-50/40' : 'border-gray-200 bg-white hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <div className={`p-2 rounded-xl ${workspaceSettings.showOperationMode ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-400'}`}>
                      <Bot className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold text-gray-900">Pestaña SecretarIA (Operación)</p>
                      <p className="text-[11px] text-gray-500">Chat operativo, delegación a sectores y bandeja de Pendientes.</p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                      workspaceSettings.showOperationMode ? 'bg-indigo-600 text-white' : 'bg-gray-200 text-gray-500'
                    }`}
                  >
                    {workspaceSettings.showOperationMode ? 'Activo' : 'Oculto'}
                  </span>
                </button>
              </div>

              {/* CRM Entity Label */}
              <div className="pt-3 border-t border-gray-100 space-y-1.5">
                <label className="block font-bold text-gray-700">Nombre de tus contactos en el CRM</label>
                <input
                  type="text"
                  value={workspaceSettings.crmEntityLabel}
                  onChange={(e) => updateWorkspaceSettings({ crmEntityLabel: e.target.value })}
                  placeholder="Ej: Clientes, Comercios, Alianzas, Alumnos..."
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-indigo-400"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-gray-100 bg-gray-50/60 flex justify-end space-x-2">
          {previewBlueprint ? (
            <>
              <button
                onClick={() => setPreviewBlueprint(null)}
                className="px-4 py-1.5 text-xs text-gray-500 hover:text-gray-800 font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmApply}
                className="flex items-center space-x-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-2xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Aplicar a mi Oficina</span>
              </button>
            </>
          ) : (
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-xl text-xs font-semibold"
            >
              Listo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
