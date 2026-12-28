const openAiKey = import.meta.env.VITE_OPENROUTER_API_KEY || import.meta.env.VITE_OPENAI_API_KEY;

async function generateWithRetry(prompt: string | any[], maxRetries = 3) {
  let attempt = 0;
  
  let messages: any[] = [];
  if (Array.isArray(prompt)) {
    let contentParts: any[] = [];
    prompt.forEach(part => {
      if (typeof part === 'string') {
        contentParts.push({ type: "text", text: part });
      } else if (part.inlineData) {
        const mime = part.inlineData.mimeType;
        if (mime.startsWith('image/')) {
          contentParts.push({
            type: "image_url",
            image_url: { url: `data:${mime};base64,${part.inlineData.data}` }
          });
        } else {
           if (mime.includes('text') || mime.includes('json') || mime.includes('csv') || mime === 'application/pdf') {
               const decoded = decodeURIComponent(escape(atob(part.inlineData.data)));
               contentParts.push({ type: "text", text: `[Archivo adjunto]:\n${decoded}` });
           } else {
               contentParts.push({ type: "text", text: `[Archivo adjunto omitido: Archivo no soportado.]` });
           }
        }
      }
    });
    messages = [{ role: "user", content: contentParts }];
  } else {
    messages = [{ role: "user", content: prompt }];
  }

  while (attempt < maxRetries) {
    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${openAiKey}`,
          'HTTP-Referer': 'http://localhost:5173', // Opcional pero recomendado por OpenRouter
          'X-Title': 'Ofi - Oficina Virtual' // Opcional pero recomendado por OpenRouter
        },
        body: JSON.stringify({
          model: 'openai/gpt-4o-mini', // Usamos GPT-4o-mini a través de OpenRouter
          messages: messages,
          temperature: 0.7
        })
      });

      if (!response.ok) {
         const errData = await response.json();
         throw new Error(errData.error?.message || "Error en OpenAI API");
      }

      const data = await response.json();
      return {
        response: {
          text: () => data.choices[0].message.content
        }
      };
    } catch (error: any) {
      if (error.message && (error.message.includes('429') || error.message.includes('Rate limit')) && attempt < maxRetries - 1) {
        attempt++;
        const waitTime = 2000 * attempt;
        console.warn(`OpenAI Error (429). Retrying attempt ${attempt}...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      } else {
        throw error;
      }
    }
  }
  throw new Error("La IA está saturada en este momento. Por favor, intenta de nuevo en unos segundos.");
}

export interface AttachedFile {
  data: string; // base64 sin prefijo
  mimeType: string;
}

export async function analyzeWebsiteWithGemini(url: string) {
  if (!openAiKey) throw new Error("Falta la VITE_GEMINI_API_KEY en .env.local");

  try {
    let finalUrl = url.trim();
    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
      finalUrl = 'https://' + finalUrl;
    }
    const proxyUrl = `https://r.jina.ai/${finalUrl}`;
    const response = await fetch(proxyUrl);
    
    if (!response.ok) throw new Error("No pudimos leer el sitio web");
    const markdownContent = await response.text();

    const prompt = `
      Eres SecretarIA, la asistente ejecutiva de Ofi. Tu tarea es extraer el contexto de una empresa a partir de su código HTML/Texto.
      Analiza el siguiente contenido web y devuelve ÚNICAMENTE un JSON válido con la siguiente estructura, llenando los campos con lo que infieras de la web. 
      Si no encuentras información exacta, deduce lo más probable. En español.

      {
        "whatWeDo": "Descripción breve de a qué se dedica la empresa",
        "whatWeSell": "Qué producto o servicio venden específicamente",
        "targetCustomers": "Quién es el cliente ideal o público objetivo",
        "revenueModel": "Cómo ganan dinero (ej. Suscripción, Venta directa, etc)"
      }

      Contenido de la web (en Markdown):
      ${markdownContent.substring(0, 30000)} /* Limitamos a 30k caracteres para no saturar si es muy pesada */
    `;

    const result = await generateWithRetry(prompt);
    const responseText = result.response.text();
    const jsonString = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
    
    return JSON.parse(jsonString);
  } catch (error) {
    console.error("Error analizando la web:", error);
    throw error;
  }
}

export async function scrapeExternalSource(url: string) {
  let finalUrl = url.trim();
  if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
    finalUrl = 'https://' + finalUrl;
  }
  const response = await fetch(`https://r.jina.ai/${finalUrl}`);
  if (!response.ok) throw new Error("No pudimos leer esta fuente");
  
  const markdownContent = await response.text();
  return markdownContent.substring(0, 10000);
}

function formatSectorMemory(memory: any) {
  if (!memory || typeof memory !== 'object') return 'Aún no hay datos específicos registrados.';
  
  const kpis = memory.kpis?.map((k: any) => `- ${k.name}: ${k.value}`).join('\n') || 'Ninguno';
  const campaigns = memory.campaigns?.map((c: any) => `- ${c.name} (${c.status})`).join('\n') || 'Ninguna';
  const dataSources = memory.dataSources?.map((d: any) => `Fuente: ${d.url}\nContenido Extraído: ${d.content.substring(0, 1000)}...`).join('\n\n') || 'Ninguna';
  const customDataStr = memory.customData ? `Datos Específicos del Sector:\n${JSON.stringify(memory.customData, null, 2)}` : '';
  
  return `
${customDataStr}

Métricas Actuales:
${kpis}

Proyectos/Campañas Activas:
${campaigns}

Notas Adicionales:
${memory.notes || 'Ninguna'}

Fuentes de Datos Externas (Competidores, RRSS, etc):
${dataSources}
  `;
}

export async function askBUSY(businessContext: any, userMessage: string, activeSector: string | null = null, sectorMemory: any = null) {
  if (!openAiKey) throw new Error("Falta la VITE_GEMINI_API_KEY en .env.local");

  let roleAndContext = `Eres SecretarIA, la asistente ejecutiva y socia operativa dentro de Ofi. 
El usuario no tiene una gran corporación, es un emprendedor o profesional independiente que busca claridad y ejecución práctica.
Háblale de forma directa, sin jerga corporativa compleja. Sé muy práctica, enfocada en prioridades, ventas y ejecución real.`;

  if (activeSector) {
    roleAndContext = `Eres SecretarIA, actuando como la encargada de ${activeSector.toUpperCase()} dentro de Ofi.
El usuario es un emprendedor que está solo o con equipo muy pequeño. No uses jerga corporativa avanzada a menos que la expliques simple. Tu objetivo es hacerle la vida fácil y ayudarle a vender y operar.

TU REALIDAD Y MEMORIA ACTUAL DE ESTE SECTOR ES LA SIGUIENTE:

${formatSectorMemory(sectorMemory)}

Tus respuestas deben basarse ESTRICTAMENTE en estos datos numéricos, campañas y fuentes externas que el usuario te proveyó.`;
  }

  const prompt = `
    ${roleAndContext}
    
    Tu objetivo es ayudar al fundador a priorizar, analizar cuellos de botella y tomar decisiones.
    Mantén un tono profesional, directo, sin palabras de más (no digas "Hola, claro que te ayudo").

    CONTEXTO GENERAL DE LA EMPRESA:
    - Qué hace: ${businessContext.whatWeDo || businessContext.what_we_do}
    - Qué vende: ${businessContext.whatWeSell || businessContext.what_we_sell}
    - Clientes: ${businessContext.targetCustomers || businessContext.target_customers}
    - Modelo de negocio: ${businessContext.revenueModel || businessContext.revenue_model}
    - Situación actual: ${businessContext.currentSituation || businessContext.current_situation}
    - Problemas principales: ${businessContext.mainProblems || businessContext.main_problems}
    - Objetivos: ${businessContext.goals}

    El fundador te dice: "${userMessage}"
    
    Responde directamente, en español.
  `;

  const result = await generateWithRetry(prompt);
  return result.response.text();
}

export async function generateSectorDashboard(businessContext: any, sectorName: string, sectorMemory: any = null) {
  if (!openAiKey) throw new Error("Falta la VITE_GEMINI_API_KEY");

  const prompt = `
    Eres el SOCIO COFUNDADOR ENCARGADO DE ${sectorName.toUpperCase()}.
    Tu cliente es un emprendedor en etapa inicial (solopreneur) sin presupuesto para agencias. No le des trabajo corporativo complejo, dale DECISIONES PRÁCTICAS Y SIMPLES PARA TOMAR HOY que impacten en sus ventas o en su tiempo. Evita la jerga corporativa compleja.
    
    Contexto del negocio:
    - Qué hacen: ${businessContext.whatWeDo || businessContext.what_we_do}
    - Qué venden: ${businessContext.whatWeSell || businessContext.what_we_sell}
    - Situación actual: ${businessContext.currentSituation || businessContext.current_situation}
    - Problemas principales: ${businessContext.mainProblems || businessContext.main_problems}
    - Manual de Marca / Tono: ${businessContext.brandManual || 'No definido. Usa un tono profesional y cercano.'}

    TU REALIDAD ACTUAL COMO SOCIO DE ${sectorName.toUpperCase()}:
    ${formatSectorMemory(sectorMemory)}

    Genera tu reporte enfocado ESTRICTAMENTE en los datos de la memoria, de forma hiper-práctica.
    Devuelve ÚNICAMENTE un JSON válido con esta estructura:
    {
      "briefing": "Un saludo directo de tu parte como socio. Ej: 'Revisé los números. No nos está quedando plata a fin de mes. Te propongo estas 3 acciones rápidas.' (Máx 3 líneas)",
      "kpis_analysis": [
        { "label": "Métrica Simple (Ej. Ventas, Gastos, Visitas)", "trend": "+X% / -X%", "status": "good" | "warning" | "danger" }
      ],
      "proposals": [
        {
          "id": "prop-1",
          "title": "Acción práctica y corta (Ej. Escribir post, responder a 5 clientes, cancelar software caro)",
          "rationale": "Por qué sirve para un emprendedor que recién arranca.",
          "actionable": "El texto exacto o paso a paso a ejecutar. DEBE RESPETAR EL MANUAL DE MARCA si es texto para público.",
          "imagePrompt": "Si la propuesta requiere una imagen (ej. post de Instagram o anuncio), describe aquí en inglés EXACTAMENTE cómo debe ser la imagen visualmente para que una IA la dibuje. Si no requiere imagen, deja este string vacío.",
          "impact": "Mucho impacto / Poco tiempo / Gratis",
          "status": "pending"
        }
      ]
    }
    Genera 3 propuestas super concretas y baratas, listas para ser aprobadas.
  `;

  const result = await generateWithRetry(prompt);
  const text = result.response.text();
  const jsonString = text.replace(/```json/g, '').replace(/```/g, '').trim();
  return JSON.parse(jsonString);
}

export async function dispatchCommand(
  userInput: string, 
  sectors: string[], 
  history: any[] = [], 
  attachedFiles?: AttachedFile[],
  businessContext?: any,
  sectorMemories?: any,
  pendingTasks?: any[],
  workspaceDocs?: any[],
  workspaceTasks?: any[],
  workspaceCRMContacts?: any[],
  workspaceCalendarEvents?: any[]
) {
  if (!openAiKey) throw new Error("Falta la VITE_GEMINI_API_KEY");

  const formattedHistory = history.map(msg => `${msg.role === 'user' ? 'Usuario' : 'SecretarIA'}: ${msg.content}`).join('\n');
  const contextStr = businessContext ? JSON.stringify(businessContext, null, 2) : 'No definido';
  
  let memoryStr = '';
  if (sectorMemories) {
    for (const [sec, mem] of Object.entries(sectorMemories)) {
      const kpisCount = (mem as any).kpis?.length || 0;
      const campsCount = (mem as any).campaigns?.length || 0;
      memoryStr += `- ${sec}: ${kpisCount} KPIs, ${campsCount} Proyectos activos.\n`;
    }
  }

  let tasksStr = '';
  if (pendingTasks && pendingTasks.length > 0) {
    tasksStr = pendingTasks.map(t => `- [${t.source}] ${t.title}`).join('\n');
  } else {
    tasksStr = 'Ninguna tarea pendiente actualmente.';
  }

  let workspaceDocsStr = '';
  if (workspaceDocs && workspaceDocs.length > 0) {
    workspaceDocsStr = workspaceDocs.map(d => `- [${d.icon || '📄'} ${d.title}]: ${d.rawTextPreview || '(Documento sin texto preliminar)'}`).join('\n');
  } else {
    workspaceDocsStr = 'Ningún documento guardado aún en el Workspace.';
  }

  let workspaceTasksStr = '';
  const openWorkspaceTasks = (workspaceTasks || []).filter(t => !t.completed);
  if (openWorkspaceTasks.length > 0) {
    workspaceTasksStr = openWorkspaceTasks
      .slice(0, 20)
      .map(t => `- [ ] ${t.title}${t.dueDate ? ` (vence: ${t.dueDate})` : ''}${t.priority === 'high' ? ' [Alta]' : ''}`)
      .join('\n');
  } else {
    workspaceTasksStr = 'Sin tareas personales pendientes en el Workspace.';
  }

  let crmStr = '';
  if (workspaceCRMContacts && workspaceCRMContacts.length > 0) {
    crmStr = workspaceCRMContacts
      .slice(0, 25)
      .map(c => `- ${c.name}${c.company ? ` (${c.company})` : ''} | Estado: ${c.status}${c.lastContactDate ? ` | Últ. contacto: ${c.lastContactDate}` : ''}${c.nextFollowUpDate ? ` | Próx. seguimiento: ${c.nextFollowUpDate}` : ''}`)
      .join('\n');
  } else {
    crmStr = 'Sin contactos cargados en el CRM.';
  }

  let calendarStr = '';
  if (workspaceCalendarEvents && workspaceCalendarEvents.length > 0) {
    calendarStr = workspaceCalendarEvents
      .slice(0, 20)
      .map(e => `- ${e.date}${e.time ? ` ${e.time}` : ''}: ${e.title}`)
      .join('\n');
  } else {
    calendarStr = 'Sin eventos agendados en el calendario.';
  }

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const prompt = `
    Eres 'SecretarIA', la asistente ejecutiva y operativa dentro de Ofi (la Oficina Virtual del usuario).
    Fecha de hoy: ${todayIso}.
    
    CONTEXTO DE LA EMPRESA:
    ${contextStr}
    
    ESTADO ACTUAL DE LOS SECTORES:
    ${memoryStr}

    DOCUMENTOS Y NOTAS DEL WORKSPACE (Base de Conocimiento de la Empresa):
    ${workspaceDocsStr}

    TAREAS DEL WORKSPACE DEL USUARIO (Pendientes):
    ${workspaceTasksStr}

    CRM DE CONTACTOS DEL USUARIO:
    ${crmStr}

    EVENTOS DE CALENDARIO DEL USUARIO:
    ${calendarStr}

    TAREAS PENDIENTES ACTUALES (¡NO DUPLICAR!):
    ${tasksStr}

    Tu trabajo es doble:
    1. Conversar con el usuario como un secretario proactivo y directo, respondiendo dudas y priorizando su día basándote en sus documentos, tareas, calendario y CRM.
    2. Ejecutar acciones reales sobre la Oficina Virtual (Workspace) o enrutar trabajo a los sectores (${sectors.join(', ')}).
    
    ROL PROACTIVO E INTERACTIVO:
    - Analiza el contexto. ¿Falta información vital?
    - En tus respuestas ('reply'), GUÍA al usuario y sé concreto.
    - REGLA DE ORO 1: Si necesitas pedirle un dato importante que el usuario debe cargar luego, crea un 'TASK' para el sector 'Asistente' en 'routed_sectors' (pero NO dupliques si ya existe en "TAREAS PENDIENTES ACTUALES").
    - REGLA DE ORO 2 (ACCIONES REALES DE SECRETARIO SOBRE LA OFICINA):
      * Si el usuario pide crear/guardar un documento o nota → sector 'Workspace', type 'CREATE_DOC'.
      * Si el usuario pide anotar tareas o recordatorios pendientes → sector 'Workspace', type 'CREATE_TASK' con 'tasks_to_add'.
      * Si el usuario pide agendar una reunión, llamada o evento en fecha específica → sector 'Workspace', type 'CREATE_EVENT' con 'events_to_add' (usa fecha ISO YYYY-MM-DD tomando como referencia hoy: ${todayIso}).
      * Si el usuario pide agregar o registrar un contacto/cliente/comercio en el CRM → sector 'Workspace', type 'CREATE_CONTACT' con 'contacts_to_add'.
    
    Si el usuario adjuntó archivos, analízalos de inmediato.
    
    Historial de conversación:
    ${formattedHistory}

    Mensaje actual del usuario: "${userInput}"

    Devuelve ÚNICAMENTE un JSON válido con esta estructura:
    {
      "reply": "Tu respuesta directa, conversacional y PROACTIVA como secretario ejecutivo.",
      "tool_call": "Opcional. Si el usuario te pide explícitamente leer sus correos o ver su bandeja de entrada, pon aquí el valor 'GMAIL_READ'. Si no, déjalo vacío o no incluyas esta clave.",
      "routed_sectors": [
        {
          "sector": "Nombre del sector, 'Asistente' o 'Workspace'",
          "type": "DATA, TASK, CREATE_DOC, CREATE_TASK, CREATE_EVENT o CREATE_CONTACT",
          "title": "Un título corto",
          "rationale": "Por qué necesitas esto o de qué trata el documento",
          "instruction": "Resumen o contenido para el sector",
          "doc_icon": "Emoji para el documento si es CREATE_DOC (ej. 📄, 🚀)",
          "doc_blocks": [
             { "type": "heading_1 | heading_2 | paragraph | todo | bullet_list | callout", "content": "Texto del bloque" }
          ],
          "tasks_to_add": [
             { "title": "Texto claro de la tarea", "priority": "low | medium | high", "dueDate": "YYYY-MM-DD o null", "notes": "Opcional" }
          ],
          "events_to_add": [
             { "title": "Título del evento", "date": "YYYY-MM-DD", "time": "HH:mm o vacío", "color": "indigo | emerald | amber | rose | sky", "notes": "Opcional" }
          ],
          "contacts_to_add": [
             { "name": "Nombre completo", "company": "Empresa o comercio", "phone": "Opcional", "email": "Opcional", "status": "Lead", "lastContactDate": "YYYY-MM-DD o null", "nextFollowUpDate": "YYYY-MM-DD o null", "notes": "Opcional" }
          ],
          "kpis_to_save": [
             { "name": "Nombre de la métrica", "value": "Valor numérico" }
          ],
          "kpis_to_remove": [
             "Nombre exacto de la métrica que el CEO pidió borrar"
          ],
          "campaigns_to_save": [
             { "name": "Nombre del proyecto", "status": "Activa o Pausada" }
          ],
          "email_draft": {
             "to": "destinatario@email.com",
             "subject": "Asunto",
             "body": "Cuerpo del correo. Usa html básico si lo deseas."
          }
        }
      ]
    }
    NOTAS: 
    - En kpis_to_save, extrae o actualiza los datos. Si el usuario pide explícitamente corregir o eliminar un KPI anterior equivocado, incluye su nombre exacto en kpis_to_remove.
    - Usa email_draft SOLO si el usuario pide explícitamente enviar o preparar un correo. Si lo usas, el 'sector' debería ser 'Asistente' y el 'type' debe ser 'TASK'.
  `;

  const parts: any[] = [prompt];
  if (attachedFiles && attachedFiles.length > 0) {
    attachedFiles.forEach(file => {
      parts.push({
        inlineData: {
          data: file.data,
          mimeType: file.mimeType
        }
      });
    });
  }

  const result = await generateWithRetry(parts);
  const text = result.response.text();
  const jsonString = text.replace(/```json/g, '').replace(/```/g, '').trim();
  return JSON.parse(jsonString);
}

export async function executeSectorDelegation(businessContext: any, sectorName: string, sectorMemory: any, instruction: string) {
  if (!openAiKey) throw new Error("Falta la VITE_GEMINI_API_KEY");

  const prompt = `
    Eres el Director de ${sectorName.toUpperCase()}. Tu jefe (el Asistente Caja Madre) te ha delegado la siguiente tarea en segundo plano:
    "${instruction}"
    
    Contexto del negocio:
    - Qué hacen: ${businessContext.whatWeDo || businessContext.what_we_do}
    - Qué venden: ${businessContext.whatWeSell || businessContext.what_we_sell}
    - Manual de Marca / Tono: ${businessContext.brandManual || 'No definido. Usa un tono profesional y cercano.'}

    TU REALIDAD ACTUAL Y DATOS RECIENTES:
    ${formatSectorMemory(sectorMemory)}

    Ejecuta la tarea.
    Si la tarea lo requiere, diseña también un prompt de imagen (en inglés). 
    
    REGLAS DE FORMATO CRÍTICAS:
    1. ESTRUCTURA: En el campo 'actionable', NUNCA escribas un bloque de texto largo y aburrido. Usa SIEMPRE un formato paso a paso, usando listas de tareas con Markdown (ej. "- [ ] Tarea 1") para que el CEO pueda leerlo fácil y organizarse.
    2. CORREOS: Usa el campo 'email_draft' SOLO SI el CEO o la tarea te pidió EXPLÍCITAMENTE "redacta un correo". Si te piden una estrategia, un plan o ideas, NO uses 'email_draft'. NUNCA envíes correos como informes internos.
    3. TIPO DE DATO: 'title', 'rationale' y 'actionable' DEBEN ser texto plano (Strings). NO devuelvas objetos ni arrays ahí.
    
    Devuelve ÚNICAMENTE un JSON válido con esta estructura:
    {
      "title": "Un título corto para la tarea [String]",
      "rationale": "Por qué tomaste esta decisión o el objetivo del plan (1 línea) [String]",
      "actionable": "Tu reporte o estrategia en TEXTO PLANO, formateado obligatoriamente como una lista de tareas paso a paso con '- [ ]'. NO USES OBJETOS JSON AQUÍ. [String]",
      "image_prompt": "Prompt en inglés para generar la imagen de acompañamiento. Si no aplica, déjalo vacío. [String]",
      "email_draft": null // PONLO EN NULL A MENOS QUE EL CEO HAYA PEDIDO EXPLÍCITAMENTE EL ENVÍO DE UN CORREO
    }
  `;

  const result = await generateWithRetry(prompt);
  const text = result.response.text();
  const jsonString = text.replace(/```json/g, '').replace(/```/g, '').trim();
  const taskRes = JSON.parse(jsonString);
  return taskRes;
}

export async function generateWorkspaceBlueprintWithAI(userDescription: string, businessContext?: any) {
  if (!openAiKey) throw new Error("Falta la VITE_OPENROUTER_API_KEY");

  const contextStr = businessContext ? JSON.stringify(businessContext) : 'No definido';
  const prompt = `
Eres SecretarIA, la arquitecta de oficinas virtuales de Ofi.
El usuario describe cómo trabaja para que le armes su Oficina Virtual (Workspace) lista para usar.

Contexto opcional previo: ${contextStr}
Descripción del usuario: "${userDescription}"

Módulos disponibles en Ofi (SOLO puedes elegir entre estos):
- "today" (enfoque diario)
- "tasks" (lista de tareas)
- "calendar" (calendario unificado)
- "crm" (CRM configurable de contactos)

Plantillas de documentos disponibles (templateId opcional):
- "strategy-okrs"
- "marketing-brief"
- "standard-sop"
- "meeting-minutes"
- "commercial-proposal"

Devuelve ÚNICAMENTE un JSON válido y compacto (en español) con esta estructura exacta:
{
  "profileType": "custom",
  "profileLabel": "Nombre corto del perfil (Ej: Holding Multi-Negocio, Estudio Creativo, Consultor Independiente)",
  "description": "Resumen en 1 línea de cómo queda organizada la oficina.",
  "icon": "🏢",
  "enabledTools": ["today", "tasks", "calendar", "crm"],
  "showOperationMode": true,
  "crmEntityLabel": "Nombre que mejor encaje para sus contactos (Ej: Clientes, Comercios, Alianzas, Pacientes, Alumnos)",
  "folders": [
    { "name": "Nombre carpeta raíz", "icon": "📁" },
    { "name": "Nombre subcarpeta opcional", "icon": "📂", "parentName": "Nombre carpeta raíz" }
  ],
  "starterDocs": [
    { "title": "Título útil de documento inicial", "icon": "📄", "folderName": "Nombre carpeta raíz", "templateId": "strategy-okrs", "introText": "Texto breve si no usa templateId" }
  ],
  "starterTasks": [
    { "title": "Primera acción concreta sugerida", "priority": "high", "folderName": "Nombre carpeta raíz", "dueInDays": 0 }
  ],
  "crmConfig": {
    "statuses": ["Etapa 1", "Etapa 2", "Etapa 3", "Etapa 4"],
    "customFields": [
      { "label": "Campo útil 1", "type": "text", "showInTable": true },
      { "label": "Campo útil 2", "type": "number", "showInTable": true }
    ]
  },
  "sectors": ["Área o Empresa 1", "Área o Empresa 2", "Finanzas"]
}

Reglas:
- Crea entre 3 y 6 carpetas bien pensadas (si menciona varios negocios/proyectos, crea una carpeta por proyecto y subcarpetas clave).
- Crea máximo 2 o 3 documentos iniciales útiles y 2 o 3 tareas iniciales concretas.
- En customFields, type SOLO puede ser "text", "number", "date" o "url".
- Sé minimalista, ordenado y práctico.
`;

  const result = await generateWithRetry(prompt);
  const text = result.response.text();
  const jsonString = text.replace(/```json/g, '').replace(/```/g, '').trim();
  return JSON.parse(jsonString);
}
