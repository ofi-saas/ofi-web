import { useState, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { Loader2, Database, Link, Trash2 } from 'lucide-react';
import { scrapeExternalSource } from '../lib/gemini';

export default function SectorDashboard({ sectorName }: { sectorName: string }) {
  const { sectorMemories, setSectorMemory } = useStore();
  
  const defaultMemory = { kpis: [], campaigns: [], notes: '', dataSources: [] };
  const savedMemory = sectorMemories[sectorName];
  const initialMemory = (savedMemory && typeof savedMemory === 'object') ? savedMemory : defaultMemory;
  
  const [memoryInput, setMemoryInput] = useState(initialMemory);
  
  const [isScraping, setIsScraping] = useState(false);
  const [newUrl, setNewUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const mem = sectorMemories[sectorName];
    setMemoryInput((mem && typeof mem === 'object') ? mem : { kpis: [], campaigns: [], notes: '', dataSources: [] });
    setError('');
  }, [sectorName, sectorMemories]);

  const handleScrapeUrl = async () => {
    if (!newUrl.trim()) return;
    setIsScraping(true);
    setError('');
    try {
      const content = await scrapeExternalSource(newUrl);
      const newMem = {
        ...memoryInput,
        dataSources: [...memoryInput.dataSources, { id: Date.now().toString(), url: newUrl, content }]
      };
      setMemoryInput(newMem);
      setSectorMemory(sectorName, newMem);
      setNewUrl('');
    } catch (err: any) {
      setError(err.message || 'Error al analizar la URL. Quizás bloquean bots.');
    } finally {
      setIsScraping(false);
    }
  };

  const handleRemoveDataSource = (id: string) => {
    const newMem = { ...memoryInput, dataSources: memoryInput.dataSources.filter(d => d.id !== id) };
    setMemoryInput(newMem);
    setSectorMemory(sectorName, newMem);
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 bg-white p-8 rounded-3xl border border-gray-200 shadow-sm h-full">
      <div className="flex items-center space-x-2 mb-2">
        <Database className="w-6 h-6 text-indigo-600" />
        <h2 className="text-2xl font-bold text-gray-900">Variables de {sectorName}</h2>
      </div>
      <p className="text-gray-500 mb-8 text-sm">
        Estos son los datos en bruto que tu Asistente y el equipo virtual están utilizando para operar. 
        Toda esta información es extraída automáticamente desde la Caja Madre.
      </p>

      {/* KPIs - Read Only */}
      <div className="mb-8 bg-gray-50 p-6 rounded-2xl border border-gray-100">
        <h3 className="font-semibold text-gray-800 mb-4">Métricas Extraídas Automáticamente</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {memoryInput.kpis.length > 0 ? memoryInput.kpis.map((kpi: any) => (
            <div key={kpi.id} className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex justify-between items-center">
              <span className="text-sm font-medium text-gray-500">{kpi.name}</span>
              <span className="text-lg font-bold text-gray-900">{kpi.value}</span>
            </div>
          )) : (
            <p className="text-sm text-gray-400 italic col-span-2">No se han detectado métricas en el Panel Central todavía.</p>
          )}
        </div>
      </div>

      {/* Campañas - Read Only */}
      <div className="mb-8">
        <h3 className="font-medium text-gray-700 mb-4">Campañas y Proyectos Activos</h3>
        <div className="space-y-3">
          {memoryInput.campaigns.length > 0 ? memoryInput.campaigns.map((camp: any) => (
            <div key={camp.id} className="flex items-center justify-between p-4 bg-white border border-gray-200 rounded-xl shadow-sm">
              <span className="font-medium text-sm text-gray-800">{camp.name}</span>
              <span className="bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-xs font-bold uppercase">{camp.status}</span>
            </div>
          )) : (
            <p className="text-sm text-gray-400 italic">No hay proyectos activos registrados.</p>
          )}
        </div>
      </div>

      {/* Scraping/Data Sources - ONLY FOR MARKETING */}
      {sectorName.toLowerCase() === 'marketing' && (
        <div className="mb-8 p-6 bg-blue-50/50 rounded-2xl border border-blue-100">
          <h3 className="font-medium text-gray-800 mb-2">Analizador de Competidores (Exclusivo Marketing)</h3>
          <p className="text-xs text-gray-500 mb-4">Pega la URL de tu Instagram, perfil de LinkedIn, o web de un competidor.</p>
          <div className="flex space-x-2 mb-4">
            <input type="url" placeholder="https://instagram.com/tu_cuenta" value={newUrl} onChange={e => setNewUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleScrapeUrl()} className="flex-1 p-3 border border-blue-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            <button onClick={handleScrapeUrl} disabled={isScraping || !newUrl} className="bg-blue-600 text-white px-5 py-3 rounded-xl text-sm font-bold hover:bg-blue-700 disabled:opacity-50 flex items-center shadow-sm">
              {isScraping ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Link className="w-4 h-4 mr-2" />}
              Analizar
            </button>
          </div>
          {error && <p className="text-red-500 text-xs mb-4">{error}</p>}
          <div className="space-y-2">
            {memoryInput.dataSources.map((ds: any) => (
              <div key={ds.id} className="flex items-center justify-between p-3 bg-white rounded-lg border border-blue-100 shadow-sm">
                <div className="truncate text-sm text-gray-600">{ds.url} <span className="text-xs text-blue-600 ml-2">(Datos extraídos)</span></div>
                <button onClick={() => handleRemoveDataSource(ds.id)} className="text-gray-400 hover:text-red-500 ml-4"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Notes */}
      <div>
        <h3 className="font-medium text-gray-700 mb-2">Contexto Histórico Cualitativo</h3>
        <textarea
          readOnly
          value={memoryInput.notes}
          placeholder="Sin historial registrado."
          className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl outline-none resize-none h-40 text-sm text-gray-600 font-mono"
        />
      </div>
    </div>
  );
}
