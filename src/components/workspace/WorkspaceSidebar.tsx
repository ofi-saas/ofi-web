import { useState } from 'react';
import { useStore } from '../../store/useStore';
import { 
  FolderPlus, 
  Plus, 
  Search, 
  Star, 
  Trash2, 
  Copy, 
  ChevronRight, 
  ChevronDown, 
  MoreHorizontal,
  Clock
} from 'lucide-react';

export default function WorkspaceSidebar() {
  const {
    user,
    activeProjectId,
    activeWorkspaceSection,
    workspaceFolders: allWorkspaceFolders,
    workspaceDocs: allWorkspaceDocs,
    activeDocId,
    activeFolderId,
    workspaceSearchQuery,
    workspaceSyncStatus,
    workspaceSyncError,
    setWorkspaceSearchQuery,
    loadWorkspaceFromCloud,
    createFolder,
    renameFolder,
    moveFolder,
    deleteFolder,
    createDocument,
    updateDocument,
    deleteDocument,
    toggleFavoriteDoc,
    duplicateDocument,
    setActiveDoc
  } = useStore();

  const workspaceFolders = allWorkspaceFolders.filter(f => (f.projectId || 'default') === activeProjectId);
  const workspaceDocs = allWorkspaceDocs.filter(d => (d.projectId || 'default') === activeProjectId);

  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('ejec_workspace_expanded_folders') || '{}');
    } catch {
      return {};
    }
  });
  const [folderMenuOpen, setFolderMenuOpen] = useState<string | null>(null);
  const [movingFolderId, setMovingFolderId] = useState<string | null>(null);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [creatingFolderIn, setCreatingFolderIn] = useState<string | null>(null); // parentId or 'root'
  const [newFolderName, setNewFolderName] = useState('');
  const [dragItem, setDragItem] = useState<{ kind: 'folder' | 'doc'; id: string } | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null); // folderId or 'root'

  const updateExpandedFolders = (updater: (prev: Record<string, boolean>) => Record<string, boolean>) => {
    setExpandedFolders(prev => {
      const next = updater(prev);
      try {
        localStorage.setItem('ejec_workspace_expanded_folders', JSON.stringify(next));
      } catch {
        // ignore storage quota error
      }
      return next;
    });
  };

  const toggleFolder = (folderId: string) => {
    updateExpandedFolders(prev => ({ ...prev, [folderId]: !prev[folderId] }));
  };

  const handleStartRename = (folderId: string, currentName: string) => {
    setRenamingFolderId(folderId);
    setRenameInput(currentName);
    setFolderMenuOpen(null);
  };

  const handleSaveRename = (folderId: string) => {
    if (renameInput.trim()) {
      renameFolder(folderId, renameInput.trim());
    }
    setRenamingFolderId(null);
  };

  const handleCreateFolder = () => {
    if (newFolderName.trim()) {
      const parentId = creatingFolderIn === 'root' ? null : creatingFolderIn;
      const createdId = createFolder(newFolderName.trim(), parentId);
      updateExpandedFolders(prev => ({
        ...prev,
        ...(parentId ? { [parentId]: true } : {}),
        [createdId]: true
      }));
    }
    setCreatingFolderIn(null);
    setNewFolderName('');
  };

  const getDescendantFolderIds = (folderId: string): Set<string> => {
    const blocked = new Set<string>([folderId]);
    let changed = true;
    while (changed) {
      changed = false;
      workspaceFolders.forEach(f => {
        if (f.parentId && blocked.has(f.parentId) && !blocked.has(f.id)) {
          blocked.add(f.id);
          changed = true;
        }
      });
    }
    return blocked;
  };

  const handleMoveFolderTo = (folderId: string, destinationParentId: string | null) => {
    const moved = moveFolder(folderId, destinationParentId);
    if (moved && destinationParentId) {
      updateExpandedFolders(prev => ({ ...prev, [destinationParentId]: true }));
    }
    setMovingFolderId(null);
    setFolderMenuOpen(null);
  };

  const handleDropOnFolder = (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverTarget(null);

    const payloadRaw = e.dataTransfer.getData('application/x-ofi-item');
    let item = dragItem;
    if (!item && payloadRaw) {
      try {
        item = JSON.parse(payloadRaw);
      } catch {
        item = null;
      }
    }
    setDragItem(null);
    if (!item) return;

    if (item.kind === 'folder') {
      if (item.id === targetFolderId) return;
      handleMoveFolderTo(item.id, targetFolderId);
    } else if (item.kind === 'doc') {
      updateDocument(item.id, { folderId: targetFolderId });
      if (targetFolderId) {
        updateExpandedFolders(prev => ({ ...prev, [targetFolderId]: true }));
      }
    }
  };

  const renderFolderNode = (folder: (typeof workspaceFolders)[number], depth = 0) => {
    const isExpanded = !!expandedFolders[folder.id];
    const childFolders = workspaceFolders.filter(f => f.parentId === folder.id);
    const docsInFolder = workspaceDocs.filter(d => d.folderId === folder.id && !d.isArchived);
    const isRenaming = renamingFolderId === folder.id;
    const isCreatingSubfolderHere = creatingFolderIn === folder.id;
    const isDropHighlight = dragOverTarget === folder.id && dragItem?.id !== folder.id;
    const isMovingThis = movingFolderId === folder.id;

    const blockedIds = isMovingThis ? getDescendantFolderIds(folder.id) : null;
    const validDestinations = isMovingThis
      ? workspaceFolders.filter(f => !blockedIds!.has(f.id) && f.id !== (folder.parentId || null))
      : [];

    return (
      <div key={folder.id} className="group/folder">
        <div
          draggable={!isRenaming}
          onDragStart={(e) => {
            e.stopPropagation();
            const payload = { kind: 'folder' as const, id: folder.id };
            setDragItem(payload);
            e.dataTransfer.setData('application/x-ofi-item', JSON.stringify(payload));
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragEnd={() => {
            setDragItem(null);
            setDragOverTarget(null);
          }}
          onDragOver={(e) => {
            if (!dragItem) return;
            if (dragItem.kind === 'folder' && getDescendantFolderIds(dragItem.id).has(folder.id)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'move';
            if (dragOverTarget !== folder.id) setDragOverTarget(folder.id);
          }}
          onDragLeave={(e) => {
            e.stopPropagation();
            if (dragOverTarget === folder.id) setDragOverTarget(null);
          }}
          onDrop={(e) => handleDropOnFolder(e, folder.id)}
          onClick={() => toggleFolder(folder.id)}
          className={`flex items-center justify-between px-2 py-1.5 rounded-md cursor-pointer transition-all ${
            isDropHighlight
              ? 'bg-indigo-100/90 text-indigo-900 ring-2 ring-indigo-400'
              : activeFolderId === folder.id
                ? 'bg-gray-200/70 text-gray-900'
                : 'hover:bg-gray-100 text-gray-700'
          }`}
        >
          <div className="flex items-center truncate mr-2 flex-1">
            <span className="mr-1 text-gray-400 hover:text-gray-600">
              {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </span>
            <span className="mr-1.5 text-xs">{folder.icon || '📁'}</span>
            {isRenaming ? (
              <input
                type="text"
                autoFocus
                value={renameInput}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setRenameInput(e.target.value)}
                onBlur={() => handleSaveRename(folder.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveRename(folder.id);
                  if (e.key === 'Escape') setRenamingFolderId(null);
                }}
                className="w-full bg-white border border-indigo-400 rounded px-1 text-xs outline-none"
              />
            ) : (
              <span className="truncate font-medium">{folder.name}</span>
            )}
          </div>

          {/* Quick folder actions */}
          <div className="flex items-center space-x-0.5 opacity-0 group-hover/folder:opacity-100 transition-opacity">
            <button
              title="Nueva página dentro"
              onClick={(e) => {
                e.stopPropagation();
                updateExpandedFolders(prev => ({ ...prev, [folder.id]: true }));
                createDocument('Sin título', folder.id);
              }}
              className="p-1 hover:bg-gray-200 text-gray-500 rounded"
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              title="Opciones de carpeta"
              onClick={(e) => {
                e.stopPropagation();
                setMovingFolderId(null);
                setFolderMenuOpen(folderMenuOpen === folder.id ? null : folder.id);
              }}
              className="p-1 hover:bg-gray-200 text-gray-500 rounded relative"
            >
              <MoreHorizontal className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Folder Options Dropdown */}
        {folderMenuOpen === folder.id && (
          <div className="ml-6 my-1 bg-white border border-gray-200 rounded-lg shadow-md p-1 z-10 space-y-0.5">
            {depth < 3 && (
              <button
                onClick={() => {
                  updateExpandedFolders(prev => ({ ...prev, [folder.id]: true }));
                  setCreatingFolderIn(folder.id);
                  setNewFolderName('');
                  setFolderMenuOpen(null);
                }}
                className="w-full text-left px-2 py-1 hover:bg-indigo-50 text-indigo-700 rounded text-[11px] font-medium"
              >
                + Nueva subcarpeta
              </button>
            )}
            <button
              onClick={() => setMovingFolderId(isMovingThis ? null : folder.id)}
              className="w-full text-left px-2 py-1 hover:bg-gray-100 rounded text-[11px] text-gray-700 flex items-center justify-between"
            >
              <span>Mover a...</span>
              <span className="text-gray-400">{isMovingThis ? '▾' : '▸'}</span>
            </button>

            {isMovingThis && (
              <div className="ml-2 pl-2 border-l border-indigo-200 space-y-0.5 py-0.5 max-h-40 overflow-y-auto">
                {folder.parentId && (
                  <button
                    onClick={() => handleMoveFolderTo(folder.id, null)}
                    className="w-full text-left px-2 py-1 hover:bg-indigo-50 text-indigo-700 rounded text-[11px] font-medium truncate"
                  >
                    📂 Raíz (nivel principal)
                  </button>
                )}
                {validDestinations.length === 0 && !folder.parentId ? (
                  <div className="px-2 py-1 text-[10px] text-gray-400 italic">No hay otras carpetas destino</div>
                ) : (
                  validDestinations.map(dest => (
                    <button
                      key={dest.id}
                      onClick={() => handleMoveFolderTo(folder.id, dest.id)}
                      className="w-full text-left px-2 py-1 hover:bg-indigo-50 text-gray-700 hover:text-indigo-700 rounded text-[11px] truncate"
                    >
                      {dest.icon || '📁'} {dest.name}
                    </button>
                  ))
                )}
              </div>
            )}

            <button
              onClick={() => handleStartRename(folder.id, folder.name)}
              className="w-full text-left px-2 py-1 hover:bg-gray-100 rounded text-[11px] text-gray-700"
            >
              Renombrar
            </button>
            <button
              onClick={() => {
                if (confirm(`¿Eliminar la carpeta "${folder.name}"? Los documentos quedarán en la raíz.`)) {
                  deleteFolder(folder.id);
                  setFolderMenuOpen(null);
                }
              }}
              className="w-full text-left px-2 py-1 hover:bg-red-50 text-red-600 rounded text-[11px]"
            >
              Eliminar
            </button>
          </div>
        )}

        {/* Subfolders & Documents inside folder */}
        {isExpanded && (
          <div className="ml-4 pl-2 border-l border-gray-200 space-y-0.5 my-0.5">
            {isCreatingSubfolderHere && (
              <div className="px-2 py-1.5 bg-white border border-indigo-200 rounded-lg shadow-xs space-y-1 my-1">
                <span className="text-[10px] font-semibold text-indigo-600 uppercase">Nueva Subcarpeta</span>
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateFolder();
                    if (e.key === 'Escape') setCreatingFolderIn(null);
                  }}
                  placeholder="Nombre de subcarpeta..."
                  className="w-full text-xs px-2 py-1 bg-gray-50 border border-gray-200 rounded outline-none focus:border-indigo-500"
                />
                <div className="flex justify-end space-x-1 pt-1">
                  <button onClick={() => setCreatingFolderIn(null)} className="px-2 py-0.5 text-[10px] text-gray-500 hover:text-gray-700">Cancelar</button>
                  <button onClick={handleCreateFolder} className="px-2 py-0.5 text-[10px] bg-indigo-600 text-white rounded font-medium">Crear</button>
                </div>
              </div>
            )}

            {childFolders.map(child => renderFolderNode(child, depth + 1))}

            {docsInFolder.length === 0 && childFolders.length === 0 && !isCreatingSubfolderHere ? (
              <div className="px-2 py-1 text-[11px] text-gray-400 italic">Carpeta vacía</div>
            ) : (
              docsInFolder.map(doc => (
                <div
                  key={doc.id}
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    const payload = { kind: 'doc' as const, id: doc.id };
                    setDragItem(payload);
                    e.dataTransfer.setData('application/x-ofi-item', JSON.stringify(payload));
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => {
                    setDragItem(null);
                    setDragOverTarget(null);
                  }}
                  onClick={() => setActiveDoc(doc.id)}
                  className={`flex items-center justify-between px-2 py-1 rounded-md cursor-pointer group/doc transition-colors ${
                    activeWorkspaceSection === 'documents' && activeDocId === doc.id ? 'bg-indigo-50 text-indigo-900 font-medium' : 'hover:bg-gray-100 text-gray-600'
                  }`}
                >
                  <div className="flex items-center truncate mr-2 flex-1">
                    <span className="mr-1.5 text-xs">{doc.icon || '📄'}</span>
                    <span className="truncate">{doc.title || 'Sin título'}</span>
                  </div>
                  <div className="flex items-center space-x-0.5 opacity-0 group-hover/doc:opacity-100 transition-opacity">
                    <button
                      title={doc.isFavorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                      onClick={(e) => { e.stopPropagation(); toggleFavoriteDoc(doc.id); }}
                      className="p-0.5 hover:text-amber-500 text-gray-400"
                    >
                      <Star className={`w-3 h-3 ${doc.isFavorite ? 'text-amber-500 fill-amber-500' : ''}`} />
                    </button>
                    <button
                      title="Duplicar página"
                      onClick={(e) => { e.stopPropagation(); duplicateDocument(doc.id); }}
                      className="p-0.5 hover:text-indigo-600 text-gray-400"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      title="Eliminar página"
                      onClick={(e) => { e.stopPropagation(); deleteDocument(doc.id); }}
                      className="p-0.5 hover:text-red-600 text-gray-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  };

  const favorites = workspaceDocs.filter(d => d.isFavorite && !d.isArchived);
  const recentDocs = [...workspaceDocs]
    .filter(d => !d.isArchived)
    .sort((a, b) => b.lastViewedAt - a.lastViewedAt)
    .slice(0, 4);

  const rootDocs = workspaceDocs.filter(d => !d.folderId && !d.isArchived);

  return (
    <div className="w-64 bg-[#fcfcfd] border-r border-gray-200 flex flex-col h-full select-none text-gray-700">
      {/* Top Search & Actions */}
      <div className="p-3 border-b border-gray-100 space-y-2">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 absolute left-2.5 text-gray-400 pointer-events-none" />
          <input
            type="text"
            value={workspaceSearchQuery}
            onChange={(e) => setWorkspaceSearchQuery(e.target.value)}
            placeholder="Buscar páginas o notas..."
            className="w-full pl-8 pr-3 py-1.5 bg-gray-100 hover:bg-gray-200/70 focus:bg-white text-xs rounded-lg border border-transparent focus:border-indigo-400 outline-none transition-all placeholder:text-gray-400"
          />
          {workspaceSearchQuery && (
            <button 
              onClick={() => setWorkspaceSearchQuery('')}
              className="absolute right-2 text-xs text-gray-400 hover:text-gray-600"
            >
              &times;
            </button>
          )}
        </div>

        <div className="flex items-center space-x-1.5">
          <button
            onClick={() => createDocument('Sin título')}
            className="flex-1 flex items-center justify-center space-x-1.5 py-1.5 px-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold transition-colors shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nueva Página</span>
          </button>
          <button
            onClick={() => setCreatingFolderIn('root')}
            title="Nueva Carpeta"
            className="p-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Navigation Tree Content */}
      <div className="flex-1 overflow-y-auto p-2 space-y-4 text-xs">
        
        {/* Creating new folder prompt (at root) */}
        {creatingFolderIn === 'root' && (
          <div className="px-2 py-1.5 bg-white border border-indigo-200 rounded-lg shadow-xs space-y-1">
            <span className="text-[10px] font-semibold text-indigo-600 uppercase">Nueva Carpeta</span>
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateFolder();
                if (e.key === 'Escape') setCreatingFolderIn(null);
              }}
              placeholder="Nombre de la carpeta..."
              className="w-full text-xs px-2 py-1 bg-gray-50 border border-gray-200 rounded outline-none focus:border-indigo-500"
            />
            <div className="flex justify-end space-x-1 pt-1">
              <button onClick={() => setCreatingFolderIn(null)} className="px-2 py-0.5 text-[10px] text-gray-500 hover:text-gray-700">Cancelar</button>
              <button onClick={handleCreateFolder} className="px-2 py-0.5 text-[10px] bg-indigo-600 text-white rounded font-medium">Crear</button>
            </div>
          </div>
        )}

        {/* Favoritos */}
        {favorites.length > 0 && (
          <div>
            <div className="flex items-center text-[11px] font-semibold text-gray-400 px-2 py-1 uppercase tracking-wider">
              <Star className="w-3 h-3 mr-1 text-amber-500 fill-amber-500" />
              <span>Favoritos</span>
            </div>
            <div className="space-y-0.5 mt-0.5">
              {favorites.map(doc => (
                <button
                  key={doc.id}
                  onClick={() => setActiveDoc(doc.id)}
                  className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md transition-colors text-left group ${
                    activeWorkspaceSection === 'documents' && activeDocId === doc.id ? 'bg-indigo-50 text-indigo-900 font-medium' : 'hover:bg-gray-100 text-gray-600'
                  }`}
                >
                  <div className="flex items-center truncate mr-2">
                    <span className="mr-1.5 text-xs">{doc.icon || '📄'}</span>
                    <span className="truncate">{doc.title || 'Sin título'}</span>
                  </div>
                  <Star 
                    onClick={(e) => { e.stopPropagation(); toggleFavoriteDoc(doc.id); }}
                    className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0 opacity-0 group-hover:opacity-100 hover:scale-110 transition-all" 
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Recientes */}
        {recentDocs.length > 0 && (
          <div>
            <div className="flex items-center text-[11px] font-semibold text-gray-400 px-2 py-1 uppercase tracking-wider">
              <Clock className="w-3 h-3 mr-1 text-gray-400" />
              <span>Recientes</span>
            </div>
            <div className="space-y-0.5 mt-0.5">
              {recentDocs.map(doc => (
                <button
                  key={doc.id}
                  onClick={() => setActiveDoc(doc.id)}
                  className={`w-full flex items-center px-2 py-1 rounded-md transition-colors text-left truncate ${
                    activeWorkspaceSection === 'documents' && activeDocId === doc.id ? 'bg-indigo-50 text-indigo-900 font-medium' : 'hover:bg-gray-100 text-gray-600'
                  }`}
                >
                  <span className="mr-1.5 text-xs">{doc.icon || '📄'}</span>
                  <span className="truncate">{doc.title || 'Sin título'}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Carpetas y Páginas */}
        <div>
          <div
            onDragOver={(e) => {
              if (!dragItem) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dragOverTarget !== 'root') setDragOverTarget('root');
            }}
            onDragLeave={() => {
              if (dragOverTarget === 'root') setDragOverTarget(null);
            }}
            onDrop={(e) => handleDropOnFolder(e, null)}
            className={`flex items-center justify-between text-[11px] font-semibold px-2 py-1 uppercase tracking-wider rounded-md transition-colors ${
              dragOverTarget === 'root'
                ? 'bg-indigo-100 text-indigo-700 ring-1 ring-indigo-400'
                : 'text-gray-400'
            }`}
          >
            <span>{dragItem ? 'Soltar aquí → Raíz' : 'Carpetas & Documentos'}</span>
          </div>

          <div className="space-y-1 mt-1">
            {workspaceFolders
              .filter(f => !f.parentId || !workspaceFolders.some(p => p.id === f.parentId))
              .map(folder => renderFolderNode(folder, 0))}

            {/* Root pages (without folder) */}
            {rootDocs.map(doc => (
              <div
                key={doc.id}
                draggable
                onDragStart={(e) => {
                  e.stopPropagation();
                  const payload = { kind: 'doc' as const, id: doc.id };
                  setDragItem(payload);
                  e.dataTransfer.setData('application/x-ofi-item', JSON.stringify(payload));
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDragItem(null);
                  setDragOverTarget(null);
                }}
                onClick={() => setActiveDoc(doc.id)}
                className={`flex items-center justify-between px-2 py-1.5 rounded-md cursor-pointer group/doc transition-colors ${
                  activeWorkspaceSection === 'documents' && activeDocId === doc.id ? 'bg-indigo-50 text-indigo-900 font-medium' : 'hover:bg-gray-100 text-gray-700'
                }`}
              >
                <div className="flex items-center truncate mr-2 flex-1">
                  <span className="mr-1.5 text-xs">{doc.icon || '📄'}</span>
                  <span className="truncate">{doc.title || 'Sin título'}</span>
                </div>
                <div className="flex items-center space-x-0.5 opacity-0 group-hover/doc:opacity-100 transition-opacity">
                  <button
                    title={doc.isFavorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                    onClick={(e) => { e.stopPropagation(); toggleFavoriteDoc(doc.id); }}
                    className="p-0.5 hover:text-amber-500 text-gray-400"
                  >
                    <Star className={`w-3 h-3 ${doc.isFavorite ? 'text-amber-500 fill-amber-500' : ''}`} />
                  </button>
                  <button
                    title="Duplicar página"
                    onClick={(e) => { e.stopPropagation(); duplicateDocument(doc.id); }}
                    className="p-0.5 hover:text-indigo-600 text-gray-400"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    title="Eliminar página"
                    onClick={(e) => { e.stopPropagation(); deleteDocument(doc.id); }}
                    className="p-0.5 hover:text-red-600 text-gray-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Footer Info: Cloud Sync Status & 0 Tokens */}
      <div className="p-3 border-t border-gray-100 bg-gray-50/50 space-y-1.5 text-[11px] text-gray-500">
        <div className="flex items-center justify-between">
          <span
            className="flex items-center truncate mr-2"
            title={workspaceSyncError || undefined}
          >
            {workspaceSyncStatus === 'synced' && (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 shrink-0"></span>
                <span className="truncate">Guardado en la nube</span>
              </>
            )}
            {(workspaceSyncStatus === 'saving' || workspaceSyncStatus === 'loading') && (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse mr-1.5 shrink-0"></span>
                <span className="truncate">{workspaceSyncStatus === 'loading' ? 'Sincronizando...' : 'Guardando...'}</span>
              </>
            )}
            {workspaceSyncStatus === 'setup_required' && (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mr-1.5 shrink-0"></span>
                <span className="truncate text-amber-700 font-medium">Falta SQL en Supabase</span>
              </>
            )}
            {workspaceSyncStatus === 'error' && (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 mr-1.5 shrink-0"></span>
                <span className="truncate text-red-600">Error de sync (local)</span>
              </>
            )}
            {workspaceSyncStatus === 'idle' && (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-gray-400 mr-1.5 shrink-0"></span>
                <span className="truncate">Autoguardado local</span>
              </>
            )}
          </span>
          <span className="text-[10px] bg-gray-200/80 px-1.5 py-0.5 rounded text-gray-600 font-medium shrink-0">0 Tokens</span>
        </div>

        {(workspaceSyncStatus === 'setup_required' || workspaceSyncStatus === 'error') && user?.id && (
          <button
            onClick={() => loadWorkspaceFromCloud(user.id, true)}
            className="w-full text-center text-[10px] py-1 px-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-md font-medium transition-colors"
          >
            Reintentar sincronización con Supabase
          </button>
        )}
      </div>
    </div>
  );
}
