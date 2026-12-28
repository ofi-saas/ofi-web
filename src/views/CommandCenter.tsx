import { useState, useRef, useEffect } from 'react';
import { useStore } from '../store/useStore';
import type { ChatMessage } from '../store/useStore';
import { dispatchCommand, executeSectorDelegation } from '../lib/gemini';
import { Plus, Send, Loader2, Database, Paperclip, CheckCircle2, MessageSquare, Briefcase, ListTodo, CheckCircle, Folder, CheckSquare, Calendar, Users, Sun, Sliders } from 'lucide-react';
import SectorDashboard from '../components/SectorDashboard';
import WorkspaceView from '../components/workspace/WorkspaceView';
import WorkspaceSetupModal from '../components/workspace/WorkspaceSetupModal';
import ProjectSwitcher from '../components/workspace/ProjectSwitcher';
import { initGoogleIdentity, requestGoogleAccess, fetchLatestEmails, sendEmail } from '../lib/gmail';
import { extractTextFromPdfFile } from '../lib/pdf';

function MainChatInterface({ replyingToTask, onClearReply, onResolveReply }: { replyingToTask: any, onClearReply: () => void, onResolveReply: (taskId: string) => void }) {
  const { businessContext, sectors, appendSectorNote, sectorMemories, activeThreadId, chatThreads, addChatMessage, createThread, deleteMessageAndRollback, pendingTasks, workspaceDocs, workspaceTasks, workspaceCRMContacts, workspaceCalendarEvents, activeProjectId, projects } = useStore();
  const inProject = (x: { projectId?: string }) => (x.projectId || 'default') === activeProjectId;
  const activeProject = projects.find(p => p.id === activeProjectId);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<{name: string, data: string, mimeType: string}[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const endOfMessagesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    initGoogleIdentity();
  }, []);

  const activeThread = chatThreads.find(t => t.id === activeThreadId);
  const messages = activeThread?.messages || [];

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (contentOverride?: string, attachedFiles?: { name: string, data: string, mimeType: string }[]) => {
    const text = contentOverride || input;
    const attachments = attachedFiles || pendingAttachments;
    
    if (!text.trim() && attachments.length === 0) return;

    setInput("");
    setPendingAttachments([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    
    const fileNames = attachments.map(a => a.name).join(', ');
    let userMessageContent = text.trim() ? text : (attachments.length > 0 ? `Analiza los archivos adjuntos: ${fileNames}` : "");
    if (replyingToTask) {
      userMessageContent = `[Respondiendo a: ${replyingToTask.title}]\n${userMessageContent}`;
      onResolveReply(replyingToTask.id);
      onClearReply();
    }
    
    const displayMessage = attachments.length > 0 ? `*[Archivos adjuntos: ${fileNames}]*\n\n${userMessageContent}` : userMessageContent;

    let threadId = activeThreadId;
    if (!threadId) {
      threadId = createThread(userMessageContent.substring(0, 30) + '...', { id: Date.now().toString(), role: 'user', content: displayMessage });
    } else {
      addChatMessage(threadId, { id: Date.now().toString(), role: 'user', content: displayMessage });
    }

    setIsLoading(true);

    try {
      const currentThread = useStore.getState().chatThreads.find(t => t.id === threadId);
      const projectContext = activeProject
        ? { ...(businessContext || {}), activeProjectName: activeProject.name }
        : businessContext;
      const res = await dispatchCommand(
        userMessageContent, 
        sectors, 
        currentThread?.messages || [], 
        attachments,
        projectContext,
        sectorMemories,
        pendingTasks.filter(inProject),
        workspaceDocs.filter(inProject),
        workspaceTasks.filter(inProject),
        workspaceCRMContacts.filter(inProject),
        workspaceCalendarEvents.filter(inProject)
      );
      
      const replyText = res.reply || "Hecho.";
      let routedInfo = "";

      if (res.routed_sectors && res.routed_sectors.length > 0) {
        const store = useStore.getState();
        res.routed_sectors.forEach((route: any) => {
          if (route.sector === 'Workspace' || route.type === 'CREATE_DOC' || route.type === 'CREATE_TASK' || route.type === 'CREATE_EVENT' || route.type === 'CREATE_CONTACT') {
            if (route.type === 'CREATE_TASK' && Array.isArray(route.tasks_to_add) && route.tasks_to_add.length > 0) {
              route.tasks_to_add.forEach((t: any) => {
                if (t?.title) {
                  store.addWorkspaceTask(t.title, {
                    priority: t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium',
                    dueDate: t.dueDate || null,
                    notes: t.notes || undefined
                  });
                }
              });
              routedInfo += `\n\n*[SecretarIA: ${route.tasks_to_add.length} tarea(s) agregada(s) a tu Oficina]*`;
            } else if (route.type === 'CREATE_EVENT' && Array.isArray(route.events_to_add) && route.events_to_add.length > 0) {
              route.events_to_add.forEach((ev: any) => {
                if (ev?.title && ev?.date) {
                  store.addCalendarEvent(ev.title, ev.date, {
                    time: ev.time || undefined,
                    color: ev.color || 'indigo',
                    notes: ev.notes || undefined
                  });
                }
              });
              routedInfo += `\n\n*[SecretarIA: ${route.events_to_add.length} evento(s) agendado(s) en tu Calendario]*`;
            } else if (route.type === 'CREATE_CONTACT' && Array.isArray(route.contacts_to_add) && route.contacts_to_add.length > 0) {
              route.contacts_to_add.forEach((c: any) => {
                if (c?.name) {
                  store.addCRMContact({
                    name: c.name,
                    company: c.company || undefined,
                    phone: c.phone || undefined,
                    email: c.email || undefined,
                    status: c.status || store.workspaceCRMConfig.statuses[0] || 'Lead',
                    lastContactDate: c.lastContactDate || null,
                    nextFollowUpDate: c.nextFollowUpDate || null,
                    notes: c.notes || undefined,
                    customValues: {}
                  });
                }
              });
              routedInfo += `\n\n*[SecretarIA: ${route.contacts_to_add.length} contacto(s) guardado(s) en tu CRM]*`;
            } else {
              const initialBlocks = route.doc_blocks && route.doc_blocks.length > 0 
                ? route.doc_blocks.map((b: any) => ({
                    id: 'b-' + Math.random().toString(36).substring(2, 8),
                    type: b.type || 'paragraph',
                    content: b.content || ''
                  }))
                : [{ id: 'b-' + Date.now(), type: 'paragraph', content: route.instruction || '' }];
              
              store.createDocument(route.title || 'Nueva Nota de Empresa', null, initialBlocks, route.doc_icon || '📄');
              routedInfo += `\n\n*[SecretarIA: Página creada en el Workspace — "${route.title || 'Nueva Nota'}"]*`;
            }
          } else if (sectors.includes(route.sector) || route.sector === 'Asistente') {
            if (route.type === 'DATA' && route.sector !== 'Asistente') {
              appendSectorNote(route.sector, route.instruction);
              if (route.kpis_to_save || route.campaigns_to_save || route.kpis_to_remove) {
                useStore.getState().mergeSectorData(route.sector, route.kpis_to_save || [], route.campaigns_to_save || [], route.kpis_to_remove || []);
              }
              routedInfo += `\n\n*[${route.sector} ha guardado nuevos datos]*`;
            } else if (route.type === 'TASK') {
              if (route.sector === 'Asistente') {
                useStore.getState().addPendingTask({
                  id: Date.now().toString() + Math.random().toString(),
                  source: 'Asistente',
                  title: route.title || 'Información Faltante Requerida',
                  rationale: route.rationale || 'Necesito que proveas esto para poder avanzar de forma estratégica.',
                  actionable: route.instruction,
                  emailDraft: route.email_draft,
                  status: 'pending',
                  createdAt: Date.now()
                });
                routedInfo += `\n\n*[Petición de información añadida a Pendientes]*`;
              } else {
                routedInfo += `\n\n*[Delegando tarea a ${route.sector} en segundo plano...]*`;
                executeSectorDelegation(businessContext, route.sector, sectorMemories[route.sector], route.instruction)
                  .then(taskRes => {
                    useStore.getState().appendSectorNote(route.sector, `✅ Ejecutado:\n${taskRes.actionable}`);
                    useStore.getState().addPendingTask({
                      id: Date.now().toString() + Math.random(),
                      source: route.sector,
                      title: taskRes.title || `Plan de ${route.sector}`,
                      rationale: taskRes.rationale || `Estrategia generada por ${route.sector}`,
                      actionable: taskRes.actionable,
                      imagePrompt: taskRes.image_prompt,
                      emailDraft: taskRes.email_draft,
                      status: 'pending',
                      createdAt: Date.now()
                    });
                    useStore.getState().addChatMessage(threadId!, {
                      id: Date.now().toString() + Math.random(),
                      role: 'assistant',
                      content: `✅ **[Notificación]** El área de **${route.sector}** ha terminado el trabajo en segundo plano: "${taskRes.title || 'Nueva Propuesta'}". Revisar panel de Pendientes.`
                    });
                  })
                  .catch(err => console.error("Error running task:", err));
              }
            }
          }
        });
      }

      if (res.tool_call === 'GMAIL_READ') {
        addChatMessage(threadId!, { id: (Date.now() + 1).toString(), role: 'assistant', content: "Solicitando acceso a tu cuenta de Gmail..." });
        try {
          const token = await requestGoogleAccess();
          const emailsText = await fetchLatestEmails(token, 5);
          
          // Silently re-trigger the AI with the fetched emails
          const loopbackMsg = `[RESULTADO DE GMAIL API]\n${emailsText}\n\nPor favor, analiza estos correos y responde al CEO basándote en ellos.`;
          addChatMessage(threadId!, { id: (Date.now() + 2).toString(), role: 'user', content: "*(Bandeja de entrada sincronizada)*" });
          handleSend(loopbackMsg, []);
        } catch (gError: any) {
          addChatMessage(threadId!, { id: (Date.now() + 3).toString(), role: 'assistant', content: `Error al conectar con Gmail: ${gError.message || 'Permiso denegado'}` });
        }
        return; // Detenemos el flujo normal porque hicimos un loopback
      }

      addChatMessage(threadId!, { id: (Date.now() + 4).toString(), role: 'assistant', content: replyText + routedInfo });
      
    } catch (err: any) {
      console.error(err);
      addChatMessage(threadId!, { id: (Date.now() + 1).toString(), role: 'assistant', content: err.message || "Error de conexión. Intenta de nuevo." });
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    for (const file of files) {
      if (file.type === 'application/pdf') {
        try {
          const text = await extractTextFromPdfFile(file);
          setPendingAttachments(prev => [...prev, { name: file.name, data: btoa(unescape(encodeURIComponent(text))), mimeType: 'text/plain' }]);
        } catch (err) {
          alert("Error leyendo el PDF. Intenta nuevamente.");
          console.error(err);
        }
      } else {
        const reader = new FileReader();
        reader.onload = async (evt) => {
          const dataUrl = evt.target?.result as string;
          const base64Data = dataUrl.split(',')[1];
          setPendingAttachments(prev => [...prev, { name: file.name, data: base64Data, mimeType: file.type }]);
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleEdit = (msg: ChatMessage) => {
    if (!activeThreadId) return;
    setInput(msg.content.replace(/\[Archivo adjunto: .*?\]\n\n/g, '').replace(/\[Respondiendo a: .*?\]\n/g, ''));
    deleteMessageAndRollback(activeThreadId, msg.id);
  };

  const handleRetry = (msg: ChatMessage) => {
    if (!activeThreadId) return;
    const cleanContent = msg.content.replace(/\[Archivo adjunto: .*?\]\n\n/g, '').replace(/\[Respondiendo a: .*?\]\n/g, '');
    deleteMessageAndRollback(activeThreadId, msg.id);
    handleSend(cleanContent);
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="bg-indigo-600 p-4 shrink-0">
        <h2 className="text-white font-medium flex items-center">
          <Database className="w-5 h-5 mr-2" />
          SecretarIA
        </h2>
        <p className="text-indigo-100 text-sm">Pídele tareas, eventos, contactos CRM, documentos o análisis.</p>
      </div>

      <div className="flex-1 p-6 overflow-y-auto space-y-6">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-4 text-gray-400">
            <MessageSquare className="w-12 h-12 text-gray-200" />
            <p className="max-w-xs">Escribe una instrucción, sube datos o pídele a SecretarIA que organice tareas, citas y contactos en tu oficina.</p>
          </div>
        )}
        
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} group`}>
            {msg.role === 'user' && (
              <div className="mr-2 flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => handleEdit(msg)} className="p-1 text-gray-400 hover:text-indigo-600 bg-white rounded-md shadow-sm border border-gray-200 text-xs" title="Editar">✏️</button>
                <button onClick={() => handleRetry(msg)} className="p-1 text-gray-400 hover:text-indigo-600 bg-white rounded-md shadow-sm border border-gray-200 text-xs" title="Reintentar">🔄</button>
              </div>
            )}
            <div className={`max-w-[80%] rounded-2xl p-4 ${msg.role === 'user' ? 'bg-indigo-50 text-indigo-900 border border-indigo-100' : 'bg-gray-50 text-gray-800 border border-gray-100'}`}>
              <div className="text-sm leading-relaxed whitespace-pre-wrap">
                {msg.content}
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 text-gray-500 flex items-center space-x-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-sm font-medium">Analizando y enrutando...</span>
            </div>
          </div>
        )}
        <div ref={endOfMessagesRef} />
      </div>

      <div className="p-4 bg-white border-t border-gray-100 shrink-0 relative">
        {replyingToTask && (
          <div className="mb-2 flex items-center bg-blue-50 text-blue-700 px-3 py-2 rounded-xl text-sm font-medium border border-blue-100">
            <MessageSquare className="w-4 h-4 mr-2" />
            <span className="truncate flex-1">Respondiendo a: {replyingToTask.title}</span>
            <button onClick={onClearReply} className="ml-2 hover:text-blue-900">&times;</button>
          </div>
        )}
        {pendingAttachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {pendingAttachments.map((att, i) => (
              <div key={i} className="flex items-center bg-indigo-50 text-indigo-700 px-3 py-2 rounded-xl text-sm font-medium border border-indigo-100 max-w-sm">
                <Paperclip className="w-4 h-4 mr-2 shrink-0" />
                <span className="truncate flex-1">{att.name}</span>
                <button onClick={() => setPendingAttachments(prev => prev.filter((_, idx) => idx !== i))} className="ml-2 hover:text-indigo-900">&times;</button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end space-x-2 bg-gray-50 p-2 rounded-2xl border border-gray-200 focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-transparent transition-all">
          <input type="file" ref={fileInputRef} className="hidden" multiple onChange={handleFileUpload} accept=".txt,.csv,.json,.pdf,.png,.jpg" />
          <button onClick={() => fileInputRef.current?.click()} className="p-3 text-gray-400 hover:text-indigo-600 transition-colors shrink-0">
            <Paperclip className="w-5 h-5" />
          </button>
          
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Sube tu CSV de gastos, pide una campaña, o haz una pregunta..."
            className="flex-1 bg-transparent border-none outline-none resize-none py-3 px-2 text-sm text-gray-700 placeholder-gray-400 min-h-[44px] max-h-32"
            rows={1}
          />
          
          <button 
            onClick={() => handleSend()}
            disabled={(!input.trim() && pendingAttachments.length === 0) || isLoading}
            className="p-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:hover:bg-indigo-600 shrink-0 shadow-sm"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function TasksPanel({ onReply, onApprove }: { onReply: (task: any) => void, onApprove: (task: any) => void }) {
  const { pendingTasks, completedTasks, resolveTask, activeProjectId } = useStore();
  const [activeTab, setActiveTab] = useState<'pending' | 'completed'>('pending');

  const inProject = (x: { projectId?: string }) => (x.projectId || 'default') === activeProjectId;
  const projectPending = pendingTasks.filter(inProject);
  const projectCompleted = completedTasks.filter(inProject);
  const tasks = activeTab === 'pending' ? projectPending : projectCompleted;

  return (
    <div className="flex flex-col h-full bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="flex justify-between items-center p-4 border-b border-gray-100 shrink-0">
        <div className="flex space-x-4">
          <button onClick={() => setActiveTab('pending')} className={`font-medium text-sm flex items-center ${activeTab === 'pending' ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}>
            <ListTodo className="w-4 h-4 mr-1.5" /> Pendientes
            {projectPending.length > 0 && <span className="ml-2 bg-indigo-100 text-indigo-700 py-0.5 px-2 rounded-full text-xs">{projectPending.length}</span>}
          </button>
          <button onClick={() => setActiveTab('completed')} className={`font-medium text-sm flex items-center ${activeTab === 'completed' ? 'text-green-600' : 'text-gray-400 hover:text-gray-600'}`}>
            <CheckCircle className="w-4 h-4 mr-1.5" /> Completados
          </button>
        </div>
      </div>

      <div className="flex-1 p-4 overflow-y-auto space-y-4">
        {tasks.length === 0 && (
          <div className="text-center text-gray-400 py-10 text-sm">
            No hay tareas en esta bandeja.
          </div>
        )}

        {tasks.map(task => (
          <div key={task.id} className="bg-white border border-gray-100 shadow-sm rounded-2xl p-5 relative">
            <div className="flex justify-between items-start mb-2">
              <span className="bg-gray-100 text-gray-600 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider">
                {task.source}
              </span>
              <span className="text-xs text-gray-400">{new Date(task.createdAt).toLocaleTimeString()}</span>
            </div>
            
            <h3 className="font-semibold text-gray-900">{typeof task.title === 'object' ? JSON.stringify(task.title) : task.title}</h3>
            <p className="text-sm text-gray-500 mb-4">{typeof task.rationale === 'object' ? JSON.stringify(task.rationale) : task.rationale}</p>
            
            <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 mb-4">
              <p className="text-sm text-gray-800 whitespace-pre-wrap">{typeof task.actionable === 'object' ? JSON.stringify(task.actionable, null, 2) : task.actionable}</p>
              {task.emailDraft && (
                <div className="mt-4 bg-white border border-gray-200 rounded-lg p-3 text-sm">
                  <p className="text-gray-500 mb-1"><strong>Para:</strong> {task.emailDraft.to}</p>
                  <p className="text-gray-500 mb-3"><strong>Asunto:</strong> {task.emailDraft.subject}</p>
                  <div className="pt-2 border-t border-gray-100 text-gray-800 whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: (typeof task.emailDraft.body === 'string' ? task.emailDraft.body : JSON.stringify(task.emailDraft.body || '')).replace(/\n/g, '<br>') }} />
                </div>
              )}
              {task.imagePrompt && (
                <div className="mt-4">
                  <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider block mb-2">Diseño Adjunto:</span>
                  <img src={`https://image.pollinations.ai/prompt/${encodeURIComponent(task.imagePrompt)}`} alt="Generated" className="w-full max-w-sm rounded-lg border border-gray-200" />
                </div>
              )}
            </div>

            {activeTab === 'pending' && (
              <div className="flex justify-end space-x-2 pt-2 border-t border-gray-50">
                {task.source === 'Asistente' ? (
                  <>
                    <button onClick={() => resolveTask(task.id, 'rejected')} className="px-4 py-2 text-sm font-medium text-gray-500 hover:text-red-600 bg-white border border-gray-200 rounded-xl">Ignorar</button>
                    <button onClick={() => onReply(task)} className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm flex items-center">
                      <MessageSquare className="w-4 h-4 mr-1.5" /> Responder
                    </button>
                  </>
                ) : (
                  <>
                    <button onClick={() => resolveTask(task.id, 'rejected')} className="px-4 py-2 text-sm font-medium text-gray-500 hover:text-red-600 bg-white border border-gray-200 rounded-xl">Rechazar</button>
                    <button onClick={() => onReply(task)} className="px-4 py-2 text-sm font-medium text-indigo-600 hover:text-indigo-800 bg-white border border-indigo-200 rounded-xl">Modificar</button>
                    <button onClick={() => onApprove(task)} className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm flex items-center">
                      <CheckCircle2 className="w-4 h-4 mr-1.5" /> {task.emailDraft ? 'Aprobar y Enviar Correo' : 'Aprobar y Pasar a Tareas'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CommandCenter() {
  const { 
    chatThreads, 
    activeThreadId, 
    setActiveThread, 
    sectors, 
    activeSector, 
    setActiveSector, 
    resolveTask,
    activeWorkspaceView,
    setActiveWorkspaceView,
    activeWorkspaceSection,
    setActiveWorkspaceSection,
    setWorkspaceSearchQuery,
    workspaceTasks,
    workspaceCalendarEvents,
    workspaceCRMContacts,
    workspaceSettings,
    activeProjectId
  } = useStore();
  const [replyingToTask, setReplyingToTask] = useState<any>(null);
  const [setupModalOpen, setSetupModalOpen] = useState(false);

  const inProject = (x: { projectId?: string }) => (x.projectId || 'default') === activeProjectId;
  const projectThreads = chatThreads.filter(inProject);
  const projectTasks = workspaceTasks.filter(inProject);
  const projectEvents = workspaceCalendarEvents.filter(inProject);
  const projectContacts = workspaceCRMContacts.filter(inProject);

  const pendingWorkspaceTasksCount = projectTasks.filter(t => !t.completed).length;
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayCalendarCount =
    projectEvents.filter(e => e.date === todayIso).length +
    projectContacts.filter(c => c.nextFollowUpDate === todayIso).length +
    projectTasks.filter(t => !t.completed && t.dueDate === todayIso).length;
  const crmContactsCount = projectContacts.length;

  const handleNewChat = () => {
    setActiveWorkspaceView('command_center');
    setActiveSector(null);
    setActiveThread(null);
    setReplyingToTask(null);
  };

  const handleReplyTask = (task: any) => {
    setActiveWorkspaceView('command_center');
    setReplyingToTask(task);
    setActiveSector(null);
  };

  const handleApproveTask = async (task: any) => {
    if (task.emailDraft) {
      try {
        const token = await requestGoogleAccess();
        await sendEmail(token, task.emailDraft.to, task.emailDraft.subject, task.emailDraft.body);
        alert('Correo enviado exitosamente.');
      } catch (e: any) {
        alert('Error al enviar el correo: ' + e.message);
        return; // No resolver si falla
      }
    }

    // Convertir propuesta aprobada en ejecución real dentro de la Oficina Virtual (Tareas + Documento)
    const store = useStore.getState();
    const rawActionable = typeof task.actionable === 'string'
      ? task.actionable
      : JSON.stringify(task.actionable || '', null, 2);

    const extractedLines = rawActionable
      .split('\n')
      .map((l: string) => l.trim())
      .filter((l: string) => /^(- \[[ xX]\] |- |\* |\d+\. )/.test(l))
      .map((l: string) => l.replace(/^(- \[[ xX]\] |- |\* |\d+\. )/, '').trim())
      .filter(Boolean);

    const targetFolder = store.workspaceFolders.find(f =>
      f.name.toLowerCase().includes((task.source || '').toLowerCase())
    );

    if (extractedLines.length > 0) {
      extractedLines.forEach((line: string) => {
        store.addWorkspaceTask(line, {
          priority: 'medium',
          folderId: targetFolder?.id || null,
          notes: `De propuesta aprobada: ${task.title}`
        });
      });
    }

    // Guardar también el documento estructurado del plan aprobado en el Workspace
    const docBlocks = [
      { id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'callout' as const, content: `Aprobado desde ${task.source}: ${task.rationale || ''}`, properties: { icon: '✅' } },
      ...(extractedLines.length > 0
        ? extractedLines.map((line: string) => ({
            id: 'b-' + Math.random().toString(36).substring(2, 8),
            type: 'todo' as const,
            content: line,
            checked: false
          }))
        : [{ id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'paragraph' as const, content: rawActionable }])
    ];

    if (task.source !== 'Asistente') {
      store.createDocument(task.title || `Plan de ${task.source}`, targetFolder?.id || null, docBlocks, '📋');
    }

    resolveTask(task.id, 'approved');

    if (activeThreadId && task.source !== 'Asistente') {
      store.addChatMessage(activeThreadId, {
        id: Date.now().toString() + Math.random(),
        role: 'assistant',
        content: `✅ **[SecretarIA]** Aprobaste **"${task.title}"**. Guardé el plan en tus Documentos${extractedLines.length > 0 ? ` y agregué **${extractedLines.length} tareas** a tu lista de Tareas en Ofi` : ''}.`
      });
    }
  };

  return (
    <div className="h-screen bg-gray-50 flex overflow-hidden">
      {/* Sidebar */}
      <div className="w-64 bg-white border-r border-gray-200 flex flex-col">
        {/* Multi-Project / Office Switcher */}
        <ProjectSwitcher />

        {/* Workspace / Operations switcher */}
        <div className="p-3 border-b border-gray-100">
          <div className="flex bg-gray-100 p-1 rounded-xl text-xs font-semibold">
            <button
              onClick={() => {
                setActiveWorkspaceView('workspace');
                setActiveWorkspaceSection('documents');
              }}
              className={`flex-1 py-1.5 px-2 rounded-lg flex items-center justify-center space-x-1.5 transition-all ${
                activeWorkspaceView === 'workspace'
                  ? 'bg-white text-indigo-700 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Folder className="w-3.5 h-3.5" />
              <span>Workspace</span>
            </button>
            {workspaceSettings.showOperationMode && (
              <button
                onClick={() => setActiveWorkspaceView('command_center')}
                className={`flex-1 py-1.5 px-2 rounded-lg flex items-center justify-center space-x-1.5 transition-all ${
                  activeWorkspaceView === 'command_center'
                    ? 'bg-white text-indigo-700 shadow-2xs font-bold'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>Operación</span>
              </button>
            )}
          </div>
        </div>

        {workspaceSettings.showOperationMode && (
          <div className="p-4 border-b border-gray-100">
            <button onClick={handleNewChat} className="w-full flex items-center justify-center space-x-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold py-2.5 px-4 rounded-xl transition-colors">
              <Plus className="w-5 h-5" />
              <span>Nueva Orden</span>
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-3 space-y-6">
          {/* Threads */}
          <div>
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider px-3 mb-2">Hilos Activos</h3>
            <div className="space-y-1">
              {projectThreads.map(thread => (
                <button 
                  key={thread.id} 
                  onClick={() => { setActiveWorkspaceView('command_center'); setActiveThread(thread.id); setActiveSector(null); }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-sm truncate transition-colors ${activeWorkspaceView === 'command_center' && activeThreadId === thread.id && !activeSector ? 'bg-gray-100 text-gray-900 font-medium' : 'text-gray-500 hover:bg-gray-50'}`}
                >
                  <MessageSquare className="w-4 h-4 inline-block mr-2 opacity-50" />
                  {thread.title}
                </button>
              ))}
            </div>
          </div>

          {/* Herramientas (Workspace) OR Sectores (Operación) */}
          {activeWorkspaceView === 'workspace' ? (
            <div>
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider px-3 mb-2">Herramientas</h3>
              <div className="space-y-1">
                {workspaceSettings.enabledTools.includes('today') && (
                  <button
                    onClick={() => {
                      setWorkspaceSearchQuery('');
                      setActiveWorkspaceSection('today');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-colors ${
                      activeWorkspaceSection === 'today'
                        ? 'bg-indigo-50 text-indigo-700 font-medium'
                        : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <span className="flex items-center">
                      <Sun className={`w-4 h-4 mr-2 ${activeWorkspaceSection === 'today' ? 'text-amber-500' : 'opacity-50'}`} />
                      Hoy
                    </span>
                    {todayCalendarCount > 0 && (
                      <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        {todayCalendarCount}
                      </span>
                    )}
                  </button>
                )}

                {workspaceSettings.enabledTools.includes('tasks') && (
                  <button
                    onClick={() => {
                      setWorkspaceSearchQuery('');
                      setActiveWorkspaceSection('tasks');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-colors ${
                      activeWorkspaceSection === 'tasks'
                        ? 'bg-indigo-50 text-indigo-700 font-medium'
                        : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <span className="flex items-center">
                      <CheckSquare className={`w-4 h-4 mr-2 ${activeWorkspaceSection === 'tasks' ? 'text-indigo-600' : 'opacity-50'}`} />
                      Tareas
                    </span>
                    {pendingWorkspaceTasksCount > 0 && (
                      <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                        {pendingWorkspaceTasksCount}
                      </span>
                    )}
                  </button>
                )}

                {workspaceSettings.enabledTools.includes('calendar') && (
                  <button
                    onClick={() => {
                      setWorkspaceSearchQuery('');
                      setActiveWorkspaceSection('calendar');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-colors ${
                      activeWorkspaceSection === 'calendar'
                        ? 'bg-indigo-50 text-indigo-700 font-medium'
                        : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <span className="flex items-center">
                      <Calendar className={`w-4 h-4 mr-2 ${activeWorkspaceSection === 'calendar' ? 'text-indigo-600' : 'opacity-50'}`} />
                      Calendario
                    </span>
                    {todayCalendarCount > 0 && (
                      <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        {todayCalendarCount} hoy
                      </span>
                    )}
                  </button>
                )}

                {workspaceSettings.enabledTools.includes('crm') && (
                  <button
                    onClick={() => {
                      setWorkspaceSearchQuery('');
                      setActiveWorkspaceSection('crm');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-colors ${
                      activeWorkspaceSection === 'crm'
                        ? 'bg-indigo-50 text-indigo-700 font-medium'
                        : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <span className="flex items-center truncate">
                      <Users className={`w-4 h-4 mr-2 shrink-0 ${activeWorkspaceSection === 'crm' ? 'text-indigo-600' : 'opacity-50'}`} />
                      <span className="truncate">CRM</span>
                    </span>
                    {crmContactsCount > 0 && (
                      <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                        {crmContactsCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div>
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider px-3 mb-2">Sectores (Vista Datos)</h3>
              <div className="space-y-1">
                {sectors.map(sector => (
                  <button
                    key={sector}
                    onClick={() => { setActiveWorkspaceView('command_center'); setActiveSector(sector); }}
                    className={`w-full text-left px-3 py-2 rounded-xl text-sm transition-colors ${activeWorkspaceView === 'command_center' && activeSector === sector ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-600 hover:bg-gray-50'}`}
                  >
                    <Briefcase className="w-4 h-4 inline-block mr-2 opacity-50" />
                    {sector}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer: Personalizar Oficina */}
        <div className="p-3 border-t border-gray-100">
          <button
            onClick={() => setSetupModalOpen(true)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:text-indigo-700 hover:bg-indigo-50/70 transition-colors"
          >
            <span className="flex items-center space-x-2 truncate">
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Personalizar oficina</span>
            </span>
            <span className="text-[10px] text-gray-400 truncate max-w-[80px]">
              {workspaceSettings.profileLabel.split(' ')[0]}
            </span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {activeWorkspaceView === 'workspace' ? (
        <div className="flex-1 p-6 h-full overflow-hidden">
          <WorkspaceView />
        </div>
      ) : (
        <div className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-6">
          {/* Left Column: Chat OR Sector Dashboard */}
          <div className="h-full min-h-0">
            {activeSector ? (
              <div className="h-full overflow-y-auto">
                <SectorDashboard sectorName={activeSector} />
              </div>
            ) : (
              <MainChatInterface 
                replyingToTask={replyingToTask} 
                onClearReply={() => setReplyingToTask(null)}
                onResolveReply={(taskId) => resolveTask(taskId, 'approved')}
              />
            )}
          </div>

          {/* Right Column: Pending Tasks */}
          <div className="h-full min-h-0 hidden lg:block">
            <TasksPanel onReply={handleReplyTask} onApprove={handleApproveTask} />
          </div>
        </div>
      )}

      {setupModalOpen && (
        <WorkspaceSetupModal onClose={() => setSetupModalOpen(false)} />
      )}
    </div>
  );
}
