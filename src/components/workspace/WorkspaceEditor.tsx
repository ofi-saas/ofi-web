import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useStore } from '../../store/useStore';
import type { DocBlock, BlockType } from '../../store/useStore';
import { WORKSPACE_TEMPLATES } from './templates';
import type { DocumentTemplate } from './templates';
import { sanitizeInlineHtml, stripHtmlTags, markdownInlineToHtml } from './richText';
import { 
  Star, 
  Trash2, 
  Sparkles, 
  Plus, 
  Image as ImageIcon, 
  CheckSquare, 
  Square, 
  GripVertical,
  Copy,
  ArrowUp, 
  ArrowDown, 
  ChevronRight,
  Smile,
  Palette,
  X,
  Loader2,
  Bold,
  Underline,
  Italic,
  Strikethrough,
  Highlighter,
  RemoveFormatting
} from 'lucide-react';
import { askBUSY } from '../../lib/gemini';

const BLOCK_TYPES: { type: BlockType; label: string; icon: string; shortcut?: string }[] = [
  { type: 'paragraph', label: 'Texto normal', icon: '📝', shortcut: 'P' },
  { type: 'heading_1', label: 'Encabezado 1', icon: 'H1', shortcut: '/h1' },
  { type: 'heading_2', label: 'Encabezado 2', icon: 'H2', shortcut: '/h2' },
  { type: 'heading_3', label: 'Encabezado 3', icon: 'H3', shortcut: '/h3' },
  { type: 'todo', label: 'Lista de tareas', icon: '☑️', shortcut: '/todo' },
  { type: 'bullet_list', label: 'Lista con viñetas', icon: '•', shortcut: '/bullet' },
  { type: 'numbered_list', label: 'Lista numerada', icon: '1.', shortcut: '/num' },
  { type: 'callout', label: 'Cuadro destacado', icon: '💡', shortcut: '/callout' },
  { type: 'quote', label: 'Cita', icon: '💬', shortcut: '/quote' },
  { type: 'divider', label: 'Línea divisoria', icon: '➖', shortcut: '/div' },
  { type: 'code', label: 'Bloque de código', icon: '💻', shortcut: '/code' },
  { type: 'image', label: 'Imagen', icon: '🖼️', shortcut: '/img' },
];

const QUICK_EMOJIS = ['📄', '🎯', '🚀', '💼', '📊', '💡', '📝', '⚙️', '🔥', '✅', '⭐', '🤝'];

const COVER_GRADIENTS = [
  'linear-gradient(135deg, #4f46e5 0%, #06b6d4 100%)',
  'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
  'linear-gradient(135deg, #064e3b 0%, #047857 100%)',
  'linear-gradient(135deg, #7c2d12 0%, #c2410c 100%)',
  'linear-gradient(135deg, #831843 0%, #db2777 100%)',
  'linear-gradient(135deg, #0f172a 0%, #334155 100%)'
];

function AutoResizingTextarea({
  value,
  onChange,
  onKeyDown,
  placeholder,
  className = '',
  rows = 1
}: {
  value: string;
  onChange: (val: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  className?: string;
  rows?: number;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    }
  };

  useEffect(() => {
    adjustHeight();
  }, [value]);

  return (
    <textarea
      ref={textareaRef}
      rows={rows}
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
        adjustHeight();
      }}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      className={`w-full resize-none overflow-hidden bg-transparent border-none outline-none block break-words whitespace-pre-wrap leading-relaxed ${className}`}
    />
  );
}

type FormatCommand = 'bold' | 'underline' | 'italic' | 'strike' | 'highlight' | 'clear';

interface ActiveFormats {
  bold: boolean;
  underline: boolean;
  italic: boolean;
  strike: boolean;
  highlight: boolean;
}

function findAncestorMark(node: Node | null, boundary: HTMLElement): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== boundary) {
    if (cur.nodeType === Node.ELEMENT_NODE) {
      const el = cur as HTMLElement;
      if (el.tagName === 'MARK') return el;
      const bg = el.style?.backgroundColor;
      if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') return el;
    }
    cur = cur.parentNode;
  }
  return null;
}

function unwrapElement(el: HTMLElement) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

function placeCaretAtEnd(el: HTMLElement) {
  el.focus();
  try {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  } catch {
    // ignore focus range errors
  }
}

function RichTextBlock({
  blockId,
  value,
  onChange,
  onKeyDown,
  onFormatCommand,
  onRegisterRef,
  onFocusBlock,
  placeholder,
  className = ''
}: {
  blockId: string;
  value: string;
  onChange: (html: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  onFormatCommand?: (cmd: FormatCommand) => void;
  onRegisterRef?: (id: string, el: HTMLDivElement | null) => void;
  onFocusBlock?: (id: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const lastHtmlRef = useRef<string | null>(null);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    onRegisterRef?.(blockId, el);
    return () => {
      onRegisterRef?.(blockId, null);
    };
  }, [blockId, onRegisterRef]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const normalizedProp = sanitizeInlineHtml(value);
    if (lastHtmlRef.current !== normalizedProp) {
      el.innerHTML = normalizedProp;
      lastHtmlRef.current = normalizedProp;
    }
  }, [value]);

  const handleInput = () => {
    const el = elRef.current;
    if (!el) return;
    // Clear ghost <br> browsers leave when deleting the last character so placeholder reappears
    if ((el.textContent || '') === '' && el.innerHTML !== '') {
      el.innerHTML = '';
    }
    const clean = sanitizeInlineHtml(el.innerHTML);
    lastHtmlRef.current = clean;
    onChange(clean);
  };

  const handleBlur = () => {
    const el = elRef.current;
    if (!el) return;
    const clean = sanitizeInlineHtml(el.innerHTML);
    if (el.innerHTML !== clean) {
      el.innerHTML = clean;
    }
    if (lastHtmlRef.current !== clean) {
      lastHtmlRef.current = clean;
      onChange(clean);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === 'b' && !e.shiftKey) {
        e.preventDefault();
        onFormatCommand?.('bold');
        return;
      }
      if (key === 'u' && !e.shiftKey) {
        e.preventDefault();
        onFormatCommand?.('underline');
        return;
      }
      if (key === 'i' && !e.shiftKey) {
        e.preventDefault();
        onFormatCommand?.('italic');
        return;
      }
      if (key === 's' && e.shiftKey) {
        e.preventDefault();
        onFormatCommand?.('strike');
        return;
      }
      if (key === 'h' && e.shiftKey) {
        e.preventDefault();
        onFormatCommand?.('highlight');
        return;
      }
    }
    onKeyDown?.(e);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text/plain');
    if (html && /<(b|strong|u|i|em|s|strike|mark)\b|font-weight|text-decoration|background-color/i.test(html)) {
      const clean = sanitizeInlineHtml(html);
      document.execCommand('insertHTML', false, clean);
    } else if (text) {
      document.execCommand('insertText', false, text);
    }
    handleInput();
  };

  return (
    <div
      ref={elRef}
      data-block-id={blockId}
      data-placeholder={placeholder || ''}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      onInput={handleInput}
      onBlur={handleBlur}
      onFocus={() => onFocusBlock?.(blockId)}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      className={`ofi-rich-block w-full bg-transparent border-none outline-none block break-words whitespace-pre-wrap leading-relaxed min-h-[1.5em] ${className}`}
    />
  );
}

export default function WorkspaceEditor() {
  const { 
    activeProjectId,
    workspaceDocs, 
    workspaceFolders: allWorkspaceFolders, 
    activeDocId, 
    updateDocument, 
    toggleFavoriteDoc, 
    deleteDocument,
    businessContext
  } = useStore();

  const workspaceFolders = allWorkspaceFolders.filter(f => (f.projectId || 'default') === activeProjectId);
  const doc = workspaceDocs.find(d => d.id === activeDocId && (d.projectId || 'default') === activeProjectId);

  const [slashMenuBlockId, setSlashMenuBlockId] = useState<string | null>(null);
  const [slashFilter, setSlashFilter] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [openBlockMenuId, setOpenBlockMenuId] = useState<string | null>(null);

  // Rich-text selection & formatting toolbar state
  const [activeFormats, setActiveFormats] = useState<ActiveFormats>({
    bold: false,
    underline: false,
    italic: false,
    strike: false,
    highlight: false
  });
  const [floatingToolbar, setFloatingToolbar] = useState<{ top: number; left: number } | null>(null);
  const blockRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lastFocusedBlockIdRef = useRef<string | null>(null);
  const pendingFocusBlockIdRef = useRef<string | null>(null);
  
  // On-demand IA prompt state (Zero automatic tokens!)
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const [activeImageBlockId, setActiveImageBlockId] = useState<string | null>(null);

  const registerBlockRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) {
      blockRefs.current[id] = el;
    } else {
      delete blockRefs.current[id];
    }
  }, []);

  const handleFocusBlock = useCallback((id: string) => {
    lastFocusedBlockIdRef.current = id;
  }, []);

  // Auto-focus newly created or previous block after state update
  useEffect(() => {
    const targetId = pendingFocusBlockIdRef.current;
    if (!targetId) return;
    const el = blockRefs.current[targetId];
    if (el) {
      pendingFocusBlockIdRef.current = null;
      placeCaretAtEnd(el);
    }
  }, [doc?.blocks]);

  const getActiveBlockElement = useCallback((): HTMLDivElement | null => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      let node: Node | null = sel.anchorNode;
      while (node) {
        if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).classList.contains('ofi-rich-block')) {
          return node as HTMLDivElement;
        }
        node = node.parentNode;
      }
    }
    return null;
  }, []);

  const syncSelectionToolbar = useCallback(() => {
    const sel = window.getSelection();
    const blockEl = getActiveBlockElement();

    if (!sel || !blockEl) {
      setFloatingToolbar(null);
      return;
    }

    const markAncestor =
      findAncestorMark(sel.anchorNode, blockEl) || findAncestorMark(sel.focusNode, blockEl);

    try {
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        underline: document.queryCommandState('underline'),
        italic: document.queryCommandState('italic'),
        strike: document.queryCommandState('strikeThrough'),
        highlight: !!markAncestor
      });
    } catch {
      // ignore queryCommandState failures in unsupported contexts
    }

    if (!sel.isCollapsed && sel.toString().trim().length > 0 && sel.rangeCount > 0) {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        const clampedLeft = Math.max(120, Math.min(window.innerWidth - 120, rect.left + rect.width / 2));
        const topPos = rect.top > 64 ? rect.top - 44 : rect.bottom + 8;
        setFloatingToolbar({ top: topPos, left: clampedLeft });
        return;
      }
    }
    setFloatingToolbar(null);
  }, [getActiveBlockElement]);

  useEffect(() => {
    document.addEventListener('selectionchange', syncSelectionToolbar);
    window.addEventListener('resize', syncSelectionToolbar);
    return () => {
      document.removeEventListener('selectionchange', syncSelectionToolbar);
      window.removeEventListener('resize', syncSelectionToolbar);
    };
  }, [syncSelectionToolbar]);

  const applyFormat = useCallback((cmd: FormatCommand) => {
    let blockEl = getActiveBlockElement();
    if (!blockEl && lastFocusedBlockIdRef.current) {
      const fallback = blockRefs.current[lastFocusedBlockIdRef.current];
      if (fallback) {
        fallback.focus();
        blockEl = fallback;
      }
    }
    if (!blockEl) return;

    const sel = window.getSelection();

    if (cmd === 'bold') {
      document.execCommand('bold', false);
    } else if (cmd === 'underline') {
      document.execCommand('underline', false);
    } else if (cmd === 'italic') {
      document.execCommand('italic', false);
    } else if (cmd === 'strike') {
      document.execCommand('strikeThrough', false);
    } else if (cmd === 'highlight') {
      const markEl =
        sel ? (findAncestorMark(sel.anchorNode, blockEl) || findAncestorMark(sel.focusNode, blockEl)) : null;
      if (markEl) {
        unwrapElement(markEl);
      } else {
        document.execCommand('hiliteColor', false, '#fef08a');
      }
    } else if (cmd === 'clear') {
      document.execCommand('removeFormat', false);
      if (sel) {
        const markEl =
          findAncestorMark(sel.anchorNode, blockEl) || findAncestorMark(sel.focusNode, blockEl);
        if (markEl) unwrapElement(markEl);
      }
      // Also remove nested marks inside selection if user selected across multiple nodes
      if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        blockEl.querySelectorAll('mark').forEach((m) => {
          if (range.intersectsNode(m)) unwrapElement(m);
        });
      }
    }

    // Trigger block sync to Zustand + localStorage + Supabase
    blockEl.dispatchEvent(new Event('input', { bubbles: true }));
    setTimeout(syncSelectionToolbar, 0);
  }, [getActiveBlockElement, syncSelectionToolbar]);

  if (!doc) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-gray-400 bg-white">
        <span className="text-4xl mb-3">📄</span>
        <h3 className="text-lg font-medium text-gray-600">Ningún documento seleccionado</h3>
        <p className="text-sm mt-1">Selecciona una página en el panel lateral o crea una nueva.</p>
      </div>
    );
  }

  const currentFolder = workspaceFolders.find(f => f.id === doc.folderId);

  // Update title
  const handleTitleChange = (newTitle: string) => {
    updateDocument(doc.id, { title: newTitle });
  };

  // Block updates
  const handleBlockChange = (blockId: string, content: string) => {
    const plain = stripHtmlTags(content);
    // Check if user is typing slash command
    if (plain.startsWith('/')) {
      setSlashMenuBlockId(blockId);
      setSlashFilter(plain.substring(1).toLowerCase());
    } else if (slashMenuBlockId === blockId) {
      setSlashMenuBlockId(null);
      setSlashFilter('');
    }

    const newBlocks = doc.blocks.map(b => b.id === blockId ? { ...b, content } : b);
    updateDocument(doc.id, { blocks: newBlocks });
  };

  const handleBlockTypeChange = (blockId: string, type: BlockType) => {
    const newBlocks = doc.blocks.map(b => {
      if (b.id !== blockId) return b;
      let cleanContent = b.content;
      if (stripHtmlTags(cleanContent).startsWith('/')) cleanContent = '';
      return { ...b, type, content: cleanContent };
    });
    pendingFocusBlockIdRef.current = blockId;
    updateDocument(doc.id, { blocks: newBlocks });
    setSlashMenuBlockId(null);
    setSlashFilter('');
  };

  const handleToggleTodo = (blockId: string) => {
    const newBlocks = doc.blocks.map(b => b.id === blockId ? { ...b, checked: !b.checked } : b);
    updateDocument(doc.id, { blocks: newBlocks });
  };

  const handleAddBlockBelow = (currentBlockId: string, type: BlockType = 'paragraph') => {
    const index = doc.blocks.findIndex(b => b.id === currentBlockId);
    const newId = 'b-' + Date.now().toString() + Math.random().toString(36).substring(2, 6);
    const newBlock: DocBlock = {
      id: newId,
      type,
      content: ''
    };
    const newBlocks = [...doc.blocks];
    newBlocks.splice(index + 1, 0, newBlock);
    pendingFocusBlockIdRef.current = newId;
    updateDocument(doc.id, { blocks: newBlocks });
  };

  const handleDeleteBlock = (blockId: string) => {
    if (doc.blocks.length <= 1) {
      // Don't delete last block, just reset it
      const newId = 'b-' + Date.now();
      pendingFocusBlockIdRef.current = newId;
      updateDocument(doc.id, { blocks: [{ id: newId, type: 'paragraph', content: '' }] });
      return;
    }
    const index = doc.blocks.findIndex(b => b.id === blockId);
    const prevBlock = index > 0 ? doc.blocks[index - 1] : null;
    if (prevBlock) {
      pendingFocusBlockIdRef.current = prevBlock.id;
    }
    const newBlocks = doc.blocks.filter(b => b.id !== blockId);
    updateDocument(doc.id, { blocks: newBlocks });
  };

  const handleMoveBlock = (blockId: string, direction: 'up' | 'down') => {
    const index = doc.blocks.findIndex(b => b.id === blockId);
    if ((direction === 'up' && index === 0) || (direction === 'down' && index === doc.blocks.length - 1)) return;
    const newBlocks = [...doc.blocks];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const [moved] = newBlocks.splice(index, 1);
    newBlocks.splice(targetIndex, 0, moved);
    updateDocument(doc.id, { blocks: newBlocks });
  };

  const handleDuplicateBlock = (blockId: string) => {
    const index = doc.blocks.findIndex(b => b.id === blockId);
    if (index === -1) return;
    const target = doc.blocks[index];
    const cloned: DocBlock = {
      ...target,
      id: 'b-' + Date.now().toString() + Math.random().toString(36).substring(2, 6)
    };
    const newBlocks = [...doc.blocks];
    newBlocks.splice(index + 1, 0, cloned);
    updateDocument(doc.id, { blocks: newBlocks });
    setOpenBlockMenuId(null);
  };

  const handleApplyTemplate = (template: DocumentTemplate) => {
    updateDocument(doc.id, {
      title: template.name,
      icon: template.icon,
      coverImage: template.coverImage,
      blocks: template.blocks.map(b => ({ ...b, id: 'b-' + Math.random().toString(36).substring(2, 8) }))
    });
  };

  // Image upload
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const dataUrl = evt.target?.result as string;
      if (activeImageBlockId) {
        const newBlocks = doc.blocks.map(b => b.id === activeImageBlockId ? { ...b, content: dataUrl, properties: { caption: file.name } } : b);
        updateDocument(doc.id, { blocks: newBlocks });
      } else {
        // Add new image block
        const newBlock: DocBlock = {
          id: 'b-' + Date.now().toString(),
          type: 'image',
          content: dataUrl,
          properties: { caption: file.name }
        };
        updateDocument(doc.id, { blocks: [...doc.blocks, newBlock] });
      }
      setActiveImageBlockId(null);
    };
    reader.readAsDataURL(file);
  };

  // Explicit AI Request (Zero tokens until explicitly invoked)
  const handleRunAiAssistant = async () => {
    if (!aiPrompt.trim()) return;
    setIsAiLoading(true);

    try {
      const currentDocText = doc.blocks.map(b => `[${b.type}] ${stripHtmlTags(b.content)}`).join('\n');
      const fullPrompt = `
Eres SecretarIA, la asistente ejecutiva de Ofi (la oficina virtual del usuario).
El usuario está editando un documento en su Workspace titulado "${doc.title}".

Contexto actual del documento:
${currentDocText}

Petición del usuario:
"${aiPrompt}"

Instrucción:
Redacta el contenido en formato Markdown estructurado (con encabezados ##, viñetas -, listas de tareas - [ ]).
Sé claro, directo, práctico y profesional. No agregues saludos innecesarios.
      `;

      const responseText = await askBUSY(businessContext || {}, fullPrompt);

      // Parse markdown response into blocks
      const lines = responseText.split('\n');
      const generatedBlocks: DocBlock[] = [];

      lines.forEach((line: string) => {
        const trimmed = line.trim();
        if (!trimmed) return;

        if (trimmed.startsWith('# ')) {
          generatedBlocks.push({ id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'heading_1', content: markdownInlineToHtml(trimmed.replace('# ', '')) });
        } else if (trimmed.startsWith('## ')) {
          generatedBlocks.push({ id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'heading_2', content: markdownInlineToHtml(trimmed.replace('## ', '')) });
        } else if (trimmed.startsWith('### ')) {
          generatedBlocks.push({ id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'heading_3', content: markdownInlineToHtml(trimmed.replace('### ', '')) });
        } else if (trimmed.startsWith('- [ ] ') || trimmed.startsWith('- [x] ')) {
          generatedBlocks.push({ id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'todo', content: markdownInlineToHtml(trimmed.replace(/- \[[ x]\] /, '')), checked: trimmed.startsWith('- [x] ') });
        } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          generatedBlocks.push({ id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'bullet_list', content: markdownInlineToHtml(trimmed.replace(/^[-*] /, '')) });
        } else if (/^\d+\. /.test(trimmed)) {
          generatedBlocks.push({ id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'numbered_list', content: markdownInlineToHtml(trimmed.replace(/^\d+\. /, '')) });
        } else if (trimmed.startsWith('> ')) {
          generatedBlocks.push({ id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'quote', content: markdownInlineToHtml(trimmed.replace('> ', '')) });
        } else if (trimmed === '---') {
          generatedBlocks.push({ id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'divider', content: '' });
        } else {
          generatedBlocks.push({ id: 'b-' + Math.random().toString(36).substring(2, 8), type: 'paragraph', content: markdownInlineToHtml(trimmed) });
        }
      });

      if (generatedBlocks.length > 0) {
        updateDocument(doc.id, { blocks: [...doc.blocks, ...generatedBlocks] });
      }

      setAiPrompt('');
      setShowAiModal(false);
    } catch (err: any) {
      alert("Error con SecretarIA: " + (err.message || 'Error de conexión'));
    } finally {
      setIsAiLoading(false);
    }
  };

  const isBlankPage = doc.blocks.length <= 1 && stripHtmlTags(doc.blocks[0]?.content || '').trim() === '' && (!doc.title || doc.title === 'Sin título');

  const filteredSlashOptions = BLOCK_TYPES.filter(opt => 
    opt.label.toLowerCase().includes(slashFilter) || 
    opt.type.toLowerCase().includes(slashFilter) ||
    (opt.shortcut && opt.shortcut.toLowerCase().includes(slashFilter))
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-white overflow-hidden relative">
      
      {/* Hidden file input for images */}
      <input 
        type="file" 
        ref={imageInputRef} 
        onChange={handleImageUpload} 
        accept="image/*" 
        className="hidden" 
      />

      {/* Top Bar / Breadcrumb / Actions */}
      <div className="h-12 border-b border-gray-100 flex items-center justify-between px-6 shrink-0 text-xs text-gray-500">
        <div className="flex items-center space-x-2 truncate">
          <span className="text-gray-400">Workspace</span>
          <ChevronRight className="w-3.5 h-3.5 text-gray-300" />
          {currentFolder ? (
            <span className="flex items-center text-gray-600 font-medium">
              <span className="mr-1">{currentFolder.icon || '📁'}</span>
              <span>{currentFolder.name}</span>
            </span>
          ) : (
            <span className="text-gray-400">Páginas Generales</span>
          )}
          <ChevronRight className="w-3.5 h-3.5 text-gray-300" />
          <span className="text-gray-800 font-semibold truncate max-w-[200px]">{doc.title || 'Sin título'}</span>
        </div>

        <div className="flex items-center space-x-2">
          {/* Move to folder selector */}
          <select
            value={doc.folderId || ''}
            onChange={(e) => updateDocument(doc.id, { folderId: e.target.value || null })}
            className="text-xs bg-gray-50 border border-gray-200 rounded-lg px-2 py-1 text-gray-600 outline-none hover:bg-gray-100 cursor-pointer"
          >
            <option value="">📁 En la raíz</option>
            {workspaceFolders.map(f => (
              <option key={f.id} value={f.id}>{f.icon || '📁'} {f.name}</option>
            ))}
          </select>

          {/* Explicit AI Button (Zero token unless clicked) */}
          <button
            onClick={() => setShowAiModal(true)}
            className="flex items-center space-x-1.5 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg font-medium transition-colors shadow-2xs"
            title="Pedir a SecretarIA que redacte o analice bajo demanda"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>SecretarIA</span>
          </button>

          {/* Favorite */}
          <button
            onClick={() => toggleFavoriteDoc(doc.id)}
            className={`p-1.5 rounded-lg border transition-colors ${
              doc.isFavorite ? 'bg-amber-50 border-amber-200 text-amber-500' : 'bg-white border-gray-200 text-gray-400 hover:text-gray-600'
            }`}
            title={doc.isFavorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
          >
            <Star className={`w-3.5 h-3.5 ${doc.isFavorite ? 'fill-amber-500' : ''}`} />
          </button>

          {/* Delete */}
          <button
            onClick={() => {
              if (confirm(`¿Eliminar la página "${doc.title || 'Sin título'}"?`)) {
                deleteDocument(doc.id);
              }
            }}
            className="p-1.5 bg-white hover:bg-red-50 hover:text-red-600 text-gray-400 border border-gray-200 rounded-lg transition-colors"
            title="Eliminar página"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Formatting Toolbar (Always accessible, zero AI tokens) */}
      <div className="h-9 border-b border-gray-100 bg-gray-50/60 flex items-center justify-between px-6 shrink-0">
        <div className="flex items-center space-x-1">
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('bold'); }}
            title="Negrita (Ctrl+B)"
            className={`flex items-center space-x-1 px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
              activeFormats.bold
                ? 'bg-indigo-100 text-indigo-700'
                : 'text-gray-600 hover:bg-gray-200/70 hover:text-gray-900'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
            <span>Negrita</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('underline'); }}
            title="Subrayado (Ctrl+U)"
            className={`flex items-center space-x-1 px-2 py-1 rounded-md text-xs font-medium transition-colors ${
              activeFormats.underline
                ? 'bg-indigo-100 text-indigo-700'
                : 'text-gray-600 hover:bg-gray-200/70 hover:text-gray-900'
            }`}
          >
            <Underline className="w-3.5 h-3.5" />
            <span>Subrayar</span>
          </button>
          <div className="w-px h-4 bg-gray-200 mx-1" />
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('italic'); }}
            title="Cursiva (Ctrl+I)"
            className={`p-1.5 rounded-md transition-colors ${
              activeFormats.italic
                ? 'bg-indigo-100 text-indigo-700'
                : 'text-gray-600 hover:bg-gray-200/70 hover:text-gray-900'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('strike'); }}
            title="Tachado (Ctrl+Shift+S)"
            className={`p-1.5 rounded-md transition-colors ${
              activeFormats.strike
                ? 'bg-indigo-100 text-indigo-700'
                : 'text-gray-600 hover:bg-gray-200/70 hover:text-gray-900'
            }`}
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('highlight'); }}
            title="Resaltar (Ctrl+Shift+H)"
            className={`flex items-center space-x-1 px-2 py-1 rounded-md text-xs font-medium transition-colors ${
              activeFormats.highlight
                ? 'bg-yellow-200 text-gray-900'
                : 'text-gray-600 hover:bg-yellow-100 hover:text-gray-900'
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Resaltar</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('clear'); }}
            title="Quitar formato"
            className="p-1.5 rounded-md text-gray-400 hover:bg-gray-200/70 hover:text-gray-700 transition-colors"
          >
            <RemoveFormatting className="w-3.5 h-3.5" />
          </button>
        </div>
        <span className="text-[11px] text-gray-400 hidden md:inline">
          Seleccioná texto o usá Ctrl+B / Ctrl+U
        </span>
      </div>

      {/* Floating Selection Bubble Toolbar (Notion-style) */}
      {floatingToolbar && (
        <div
          style={{ top: `${floatingToolbar.top}px`, left: `${floatingToolbar.left}px` }}
          className="fixed -translate-x-1/2 z-50 flex items-center space-x-0.5 bg-gray-900 text-white px-1.5 py-1 rounded-xl shadow-xl border border-gray-700/80"
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('bold'); }}
            title="Negrita (Ctrl+B)"
            className={`p-1.5 rounded-lg transition-colors ${
              activeFormats.bold ? 'bg-indigo-500 text-white' : 'hover:bg-gray-700 text-gray-200'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('underline'); }}
            title="Subrayado (Ctrl+U)"
            className={`p-1.5 rounded-lg transition-colors ${
              activeFormats.underline ? 'bg-indigo-500 text-white' : 'hover:bg-gray-700 text-gray-200'
            }`}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('italic'); }}
            title="Cursiva (Ctrl+I)"
            className={`p-1.5 rounded-lg transition-colors ${
              activeFormats.italic ? 'bg-indigo-500 text-white' : 'hover:bg-gray-700 text-gray-200'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('strike'); }}
            title="Tachado (Ctrl+Shift+S)"
            className={`p-1.5 rounded-lg transition-colors ${
              activeFormats.strike ? 'bg-indigo-500 text-white' : 'hover:bg-gray-700 text-gray-200'
            }`}
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-gray-700 mx-0.5" />
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('highlight'); }}
            title="Resaltar (Ctrl+Shift+H)"
            className={`p-1.5 rounded-lg transition-colors ${
              activeFormats.highlight ? 'bg-yellow-400 text-gray-900' : 'hover:bg-gray-700 text-yellow-300'
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); applyFormat('clear'); }}
            title="Quitar formato"
            className="p-1.5 rounded-lg hover:bg-gray-700 text-gray-400 hover:text-white transition-colors"
          >
            <RemoveFormatting className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Editor Body */}
      <div 
        className="flex-1 overflow-y-auto"
        onScroll={() => { if (floatingToolbar) setFloatingToolbar(null); }}
        onClick={() => { if (openBlockMenuId) setOpenBlockMenuId(null); }}
      >
        
        {/* Cover Image Banner (if set) */}
        {doc.coverImage && (
          <div 
            className="w-full h-36 relative group" 
            style={{ background: doc.coverImage }}
          >
            <div className="absolute right-4 bottom-3 opacity-0 group-hover:opacity-100 transition-opacity flex space-x-2">
              <button 
                onClick={() => setShowCoverPicker(true)}
                className="px-2.5 py-1 bg-black/60 hover:bg-black/80 text-white text-xs rounded-md backdrop-blur-xs font-medium"
              >
                Cambiar portada
              </button>
              <button 
                onClick={() => updateDocument(doc.id, { coverImage: undefined })}
                className="px-2 py-1 bg-black/60 hover:bg-red-600 text-white text-xs rounded-md backdrop-blur-xs"
              >
                Quitar
              </button>
            </div>
          </div>
        )}

        {/* Content Container (Constrained width like Notion) */}
        <div className="max-w-3xl mx-auto px-12 py-8">
          
          {/* Header Controls: Add Icon / Add Cover */}
          <div className="flex items-center space-x-3 mb-3 text-xs text-gray-400">
            {!doc.icon && (
              <button 
                onClick={() => setShowEmojiPicker(true)}
                className="hover:text-gray-700 flex items-center space-x-1 py-0.5 px-1.5 rounded hover:bg-gray-100 transition-colors"
              >
                <Smile className="w-3.5 h-3.5" />
                <span>Añadir ícono</span>
              </button>
            )}
            {!doc.coverImage && (
              <button 
                onClick={() => setShowCoverPicker(true)}
                className="hover:text-gray-700 flex items-center space-x-1 py-0.5 px-1.5 rounded hover:bg-gray-100 transition-colors"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Añadir portada</span>
              </button>
            )}
          </div>

          {/* Emoji Icon Picker Modal/Dropdown */}
          {showEmojiPicker && (
            <div className="mb-4 p-3 bg-white border border-gray-200 rounded-xl shadow-lg w-64 z-20">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-semibold text-gray-700">Elige un emoji</span>
                <button onClick={() => setShowEmojiPicker(false)} className="text-gray-400 hover:text-gray-600">&times;</button>
              </div>
              <div className="grid grid-cols-6 gap-1.5 text-lg">
                {QUICK_EMOJIS.map(em => (
                  <button
                    key={em}
                    onClick={() => { updateDocument(doc.id, { icon: em }); setShowEmojiPicker(false); }}
                    className="p-1 hover:bg-gray-100 rounded text-center transition-colors"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Cover Picker Dropdown */}
          {showCoverPicker && (
            <div className="mb-4 p-3 bg-white border border-gray-200 rounded-xl shadow-lg z-20 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-gray-700">Elige un estilo de portada</span>
                <button onClick={() => setShowCoverPicker(false)} className="text-gray-400 hover:text-gray-600">&times;</button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {COVER_GRADIENTS.map((grad, i) => (
                  <div
                    key={i}
                    onClick={() => { updateDocument(doc.id, { coverImage: grad }); setShowCoverPicker(false); }}
                    className="h-14 rounded-lg cursor-pointer hover:scale-102 transition-transform shadow-xs"
                    style={{ background: grad }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Document Icon (large) */}
          {doc.icon && (
            <div className="mb-2 relative inline-block group">
              <button 
                onClick={() => setShowEmojiPicker(!showEmojiPicker)} 
                className="text-4xl p-1 rounded-lg hover:bg-gray-100 transition-colors"
                title="Cambiar ícono"
              >
                {doc.icon}
              </button>
              <button 
                onClick={() => updateDocument(doc.id, { icon: undefined })}
                className="absolute -top-1 -right-1 bg-gray-200 hover:bg-red-500 hover:text-white rounded-full p-0.5 text-[9px] opacity-0 group-hover:opacity-100 transition-opacity"
              >
                &times;
              </button>
            </div>
          )}

          {/* Document Title (Auto-wrapping & Auto-resizing) */}
          <AutoResizingTextarea
            value={doc.title}
            onChange={handleTitleChange}
            placeholder="Sin título"
            className="text-3xl font-extrabold text-gray-900 placeholder:text-gray-300 pb-2 mb-4"
          />

          {/* Blank Page State: Show Templates Selection */}
          {isBlankPage && (
            <div className="mt-4 mb-8 p-6 bg-gray-50 border border-gray-200/80 rounded-2xl">
              <div className="flex items-center space-x-2 mb-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                  Comienza con una plantilla de negocio lista
                </h4>
              </div>
              <p className="text-xs text-gray-500 mb-4">
                Elige una estructura preconfigurada o simplemente escribe abajo libremente.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {WORKSPACE_TEMPLATES.map(tpl => (
                  <div
                    key={tpl.id}
                    onClick={() => handleApplyTemplate(tpl)}
                    className="p-3.5 bg-white hover:bg-indigo-50/50 border border-gray-200 hover:border-indigo-200 rounded-xl cursor-pointer transition-all shadow-2xs group"
                  >
                    <div className="flex items-start space-x-2.5">
                      <span className="text-2xl">{tpl.icon}</span>
                      <div>
                        <h5 className="text-xs font-bold text-gray-900 group-hover:text-indigo-600 transition-colors">{tpl.name}</h5>
                        <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">{tpl.description}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Blocks List */}
          <div className="space-y-1.5 pb-24">
            {doc.blocks.map((block, idx) => {
              const isSlashOpen = slashMenuBlockId === block.id;

              return (
                <div key={block.id} className="relative group/block my-1 rounded-lg transition-colors">
                  
                  {/* Left Block Controls (Hover Only - strictly to the left of the block, 100% outside with margin) */}
                  <div className="absolute -left-9 top-1 opacity-0 group-hover/block:opacity-100 transition-opacity flex items-center space-x-0.5 text-gray-400 z-20">
                    <button
                      onClick={() => handleAddBlockBelow(block.id)}
                      title="Añadir bloque abajo"
                      className="p-1 hover:text-indigo-600 hover:bg-gray-100 rounded"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setOpenBlockMenuId(openBlockMenuId === block.id ? null : block.id)}
                      title="Opciones del bloque"
                      className="p-1 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </button>

                    {/* Block Options Dropdown Menu */}
                    {openBlockMenuId === block.id && (
                      <div 
                        className="absolute left-0 top-7 w-44 bg-white border border-gray-200 rounded-xl shadow-xl p-1 z-30 text-xs space-y-0.5 text-gray-700"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => { handleMoveBlock(block.id, 'up'); setOpenBlockMenuId(null); }}
                          disabled={idx === 0}
                          className="w-full flex items-center space-x-2 px-2.5 py-1.5 hover:bg-gray-100 rounded-lg text-left disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <ArrowUp className="w-3.5 h-3.5 text-gray-400" />
                          <span>Subir bloque</span>
                        </button>
                        <button
                          onClick={() => { handleMoveBlock(block.id, 'down'); setOpenBlockMenuId(null); }}
                          disabled={idx === doc.blocks.length - 1}
                          className="w-full flex items-center space-x-2 px-2.5 py-1.5 hover:bg-gray-100 rounded-lg text-left disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <ArrowDown className="w-3.5 h-3.5 text-gray-400" />
                          <span>Bajar bloque</span>
                        </button>
                        <button
                          onClick={() => handleDuplicateBlock(block.id)}
                          className="w-full flex items-center space-x-2 px-2.5 py-1.5 hover:bg-gray-100 rounded-lg text-left"
                        >
                          <Copy className="w-3.5 h-3.5 text-gray-400" />
                          <span>Duplicar bloque</span>
                        </button>
                        <div className="border-t border-gray-100 my-0.5" />
                        <button
                          onClick={() => { handleDeleteBlock(block.id); setOpenBlockMenuId(null); }}
                          className="w-full flex items-center space-x-2 px-2.5 py-1.5 hover:bg-red-50 text-red-600 rounded-lg text-left"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-red-500" />
                          <span>Eliminar bloque</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Block Content Renderers by Type */}
                  <div className="w-full min-w-0">
                    
                    {/* Heading 1 */}
                    {block.type === 'heading_1' && (
                      <RichTextBlock
                        blockId={block.id}
                        value={block.content}
                        onChange={(val) => handleBlockChange(block.id, val)}
                        onFormatCommand={applyFormat}
                        onRegisterRef={registerBlockRef}
                        onFocusBlock={handleFocusBlock}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleAddBlockBelow(block.id, 'paragraph');
                          }
                          if (e.key === 'Backspace' && !stripHtmlTags(block.content)) {
                            e.preventDefault();
                            handleBlockTypeChange(block.id, 'paragraph');
                          }
                        }}
                        placeholder="Encabezado 1..."
                        className="text-2xl font-bold text-gray-900 py-1"
                      />
                    )}

                    {/* Heading 2 */}
                    {block.type === 'heading_2' && (
                      <RichTextBlock
                        blockId={block.id}
                        value={block.content}
                        onChange={(val) => handleBlockChange(block.id, val)}
                        onFormatCommand={applyFormat}
                        onRegisterRef={registerBlockRef}
                        onFocusBlock={handleFocusBlock}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleAddBlockBelow(block.id, 'paragraph');
                          }
                          if (e.key === 'Backspace' && !stripHtmlTags(block.content)) {
                            e.preventDefault();
                            handleBlockTypeChange(block.id, 'paragraph');
                          }
                        }}
                        placeholder="Encabezado 2..."
                        className="text-xl font-semibold text-gray-800 py-1"
                      />
                    )}

                    {/* Heading 3 */}
                    {block.type === 'heading_3' && (
                      <RichTextBlock
                        blockId={block.id}
                        value={block.content}
                        onChange={(val) => handleBlockChange(block.id, val)}
                        onFormatCommand={applyFormat}
                        onRegisterRef={registerBlockRef}
                        onFocusBlock={handleFocusBlock}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleAddBlockBelow(block.id, 'paragraph');
                          }
                          if (e.key === 'Backspace' && !stripHtmlTags(block.content)) {
                            e.preventDefault();
                            handleBlockTypeChange(block.id, 'paragraph');
                          }
                        }}
                        placeholder="Encabezado 3..."
                        className="text-base font-semibold text-gray-700 py-0.5"
                      />
                    )}

                    {/* Paragraph */}
                    {block.type === 'paragraph' && (
                      <RichTextBlock
                        blockId={block.id}
                        value={block.content}
                        onChange={(val) => handleBlockChange(block.id, val)}
                        onFormatCommand={applyFormat}
                        onRegisterRef={registerBlockRef}
                        onFocusBlock={handleFocusBlock}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleAddBlockBelow(block.id, 'paragraph');
                          }
                          if (e.key === 'Backspace' && !stripHtmlTags(block.content)) {
                            e.preventDefault();
                            handleDeleteBlock(block.id);
                          }
                        }}
                        placeholder="Escribe algo, o escribe '/' para ver opciones..."
                        className="text-sm text-gray-700 py-1 leading-relaxed"
                      />
                    )}

                    {/* To-Do */}
                    {block.type === 'todo' && (
                      <div className="flex items-start space-x-2 py-1">
                        <button 
                          onClick={() => handleToggleTodo(block.id)}
                          className="text-gray-400 hover:text-indigo-600 transition-colors shrink-0 mt-0.5"
                        >
                          {block.checked ? (
                            <CheckSquare className="w-4 h-4 text-indigo-600" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <RichTextBlock
                          blockId={block.id}
                          value={block.content}
                          onChange={(val) => handleBlockChange(block.id, val)}
                          onFormatCommand={applyFormat}
                          onRegisterRef={registerBlockRef}
                          onFocusBlock={handleFocusBlock}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleAddBlockBelow(block.id, 'todo');
                            }
                            if (e.key === 'Backspace' && !stripHtmlTags(block.content)) {
                              e.preventDefault();
                              handleBlockTypeChange(block.id, 'paragraph');
                            }
                          }}
                          placeholder="Tarea pendiente..."
                          className={`text-sm ${
                            block.checked ? 'line-through text-gray-400' : 'text-gray-800'
                          }`}
                        />
                      </div>
                    )}

                    {/* Bullet List */}
                    {block.type === 'bullet_list' && (
                      <div className="flex items-start space-x-2 py-0.5">
                        <span className="text-gray-400 font-bold ml-1 text-sm shrink-0 mt-0.5">•</span>
                        <RichTextBlock
                          blockId={block.id}
                          value={block.content}
                          onChange={(val) => handleBlockChange(block.id, val)}
                          onFormatCommand={applyFormat}
                          onRegisterRef={registerBlockRef}
                          onFocusBlock={handleFocusBlock}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleAddBlockBelow(block.id, 'bullet_list');
                            }
                            if (e.key === 'Backspace' && !stripHtmlTags(block.content)) {
                              e.preventDefault();
                              handleBlockTypeChange(block.id, 'paragraph');
                            }
                          }}
                          placeholder="Elemento de lista..."
                          className="text-sm text-gray-700 py-0.5"
                        />
                      </div>
                    )}

                    {/* Numbered List */}
                    {block.type === 'numbered_list' && (
                      <div className="flex items-start space-x-2 py-0.5">
                        <span className="text-gray-400 font-medium text-xs ml-1 shrink-0 mt-1">{idx + 1}.</span>
                        <RichTextBlock
                          blockId={block.id}
                          value={block.content}
                          onChange={(val) => handleBlockChange(block.id, val)}
                          onFormatCommand={applyFormat}
                          onRegisterRef={registerBlockRef}
                          onFocusBlock={handleFocusBlock}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleAddBlockBelow(block.id, 'numbered_list');
                            }
                            if (e.key === 'Backspace' && !stripHtmlTags(block.content)) {
                              e.preventDefault();
                              handleBlockTypeChange(block.id, 'paragraph');
                            }
                          }}
                          placeholder="Elemento numerado..."
                          className="text-sm text-gray-700 py-0.5"
                        />
                      </div>
                    )}

                    {/* Callout */}
                    {block.type === 'callout' && (
                      <div className="flex items-start space-x-2.5 p-3.5 bg-gray-50 border border-gray-200/90 rounded-xl my-1">
                        <span className="text-lg shrink-0 mt-0.5">{block.properties?.icon || '💡'}</span>
                        <RichTextBlock
                          blockId={block.id}
                          value={block.content}
                          onChange={(val) => handleBlockChange(block.id, val)}
                          onFormatCommand={applyFormat}
                          onRegisterRef={registerBlockRef}
                          onFocusBlock={handleFocusBlock}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleAddBlockBelow(block.id, 'paragraph');
                            }
                          }}
                          placeholder="Texto destacado, aviso o regla clave..."
                          className="text-sm text-gray-800 leading-relaxed"
                        />
                      </div>
                    )}

                    {/* Quote */}
                    {block.type === 'quote' && (
                      <div className="border-l-3 border-indigo-400 pl-3 py-1 my-1">
                        <RichTextBlock
                          blockId={block.id}
                          value={block.content}
                          onChange={(val) => handleBlockChange(block.id, val)}
                          onFormatCommand={applyFormat}
                          onRegisterRef={registerBlockRef}
                          onFocusBlock={handleFocusBlock}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleAddBlockBelow(block.id, 'paragraph');
                            }
                          }}
                          placeholder="Cita o principio..."
                          className="text-sm italic text-gray-600"
                        />
                      </div>
                    )}

                    {/* Divider */}
                    {block.type === 'divider' && (
                      <div className="py-2">
                        <hr className="border-gray-200" />
                      </div>
                    )}

                    {/* Code */}
                    {block.type === 'code' && (
                      <div className="bg-gray-900 text-gray-100 p-3 rounded-xl font-mono text-xs my-1">
                        <textarea
                          rows={3}
                          value={block.content}
                          onChange={(e) => handleBlockChange(block.id, e.target.value)}
                          placeholder="// Escribe código, JSON o configuración..."
                          className="w-full bg-transparent border-none outline-none text-emerald-400 font-mono resize-y"
                        />
                      </div>
                    )}

                    {/* Image */}
                    {block.type === 'image' && (
                      <div className="my-2 border border-gray-200 rounded-xl overflow-hidden bg-gray-50 p-2">
                        {block.content ? (
                          <div>
                            <img src={block.content} alt={block.properties?.caption || 'Imagen'} className="max-h-96 w-auto rounded-lg mx-auto object-cover" />
                            <input
                              type="text"
                              value={block.properties?.caption || ''}
                              onChange={(e) => {
                                const newBlocks = doc.blocks.map(b => b.id === block.id ? { ...b, properties: { ...b.properties, caption: e.target.value } } : b);
                                updateDocument(doc.id, { blocks: newBlocks });
                              }}
                              placeholder="Pie de foto opcional..."
                              className="w-full text-center text-xs text-gray-400 border-none outline-none mt-1.5 bg-transparent"
                            />
                          </div>
                        ) : (
                          <div 
                            onClick={() => {
                              setActiveImageBlockId(block.id);
                              imageInputRef.current?.click();
                            }}
                            className="p-6 text-center cursor-pointer hover:bg-gray-100 rounded-lg border-2 border-dashed border-gray-300"
                          >
                            <ImageIcon className="w-8 h-8 text-gray-400 mx-auto mb-1" />
                            <span className="text-xs text-gray-500 font-medium">Haz clic para subir una imagen</span>
                          </div>
                        )}
                      </div>
                    )}

                  </div>

                  {/* Slash Commands Dropdown */}
                  {isSlashOpen && (
                    <div className="absolute left-8 top-8 w-60 bg-white border border-gray-200 rounded-xl shadow-xl p-1 z-30 max-h-60 overflow-y-auto">
                      <div className="px-2 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Bloques básicos
                      </div>
                      {filteredSlashOptions.length === 0 ? (
                        <div className="p-2 text-xs text-gray-400 text-center">No hay coincidencias</div>
                      ) : (
                        filteredSlashOptions.map(opt => (
                          <button
                            key={opt.type}
                            onClick={() => {
                              if (opt.type === 'image') {
                                handleBlockTypeChange(block.id, 'image');
                                setActiveImageBlockId(block.id);
                                imageInputRef.current?.click();
                              } else {
                                handleBlockTypeChange(block.id, opt.type);
                              }
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg text-xs text-gray-700 transition-colors text-left"
                          >
                            <div className="flex items-center space-x-2">
                              <span className="w-5 text-center text-sm">{opt.icon}</span>
                              <span className="font-medium">{opt.label}</span>
                            </div>
                            {opt.shortcut && <span className="text-[10px] text-gray-400 font-mono">{opt.shortcut}</span>}
                          </button>
                        ))
                      )}
                    </div>
                  )}

                </div>
              );
            })}
          </div>

        </div>
      </div>

      {/* On-Demand AI Assistant Modal (Zero automatic tokens!) */}
      {showAiModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-gray-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-indigo-600">
                <Sparkles className="w-5 h-5" />
                <h3 className="font-bold text-gray-900 text-sm">SecretarIA — Asistente de Documentos</h3>
              </div>
              <button onClick={() => setShowAiModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-gray-500">
              Pídele a SecretarIA que redacte un borrador, investigue un plan o resuma ideas usando el contexto de tu oficina. Solo gastará tokens cuando presiones "Generar".
            </p>

            <textarea
              autoFocus
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Ejemplo: 'Redacta un protocolo de atención de reclamos para delivery' o 'Genera 5 ideas de promociones para Santo Tomé'..."
              className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none focus:border-indigo-500 resize-none h-28"
            />

            <div className="flex justify-between items-center pt-2 border-t border-gray-100">
              <span className="text-[10px] text-gray-400">Contexto: {doc.title}</span>
              <div className="flex space-x-2">
                <button
                  onClick={() => setShowAiModal(false)}
                  className="px-3 py-1.5 text-xs text-gray-500 hover:text-gray-700 font-medium"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleRunAiAssistant}
                  disabled={!aiPrompt.trim() || isAiLoading}
                  className="flex items-center space-x-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
                >
                  {isAiLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Redactando...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Generar en Documento</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
