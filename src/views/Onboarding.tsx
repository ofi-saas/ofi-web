import { useState } from 'react';
import { useStore } from '../store/useStore';
import { ArrowRight, Briefcase, Globe, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { analyzeWebsiteWithGemini } from '../lib/gemini';

export default function Onboarding() {
  const { setBusinessContext } = useStore();
  const [step, setStep] = useState(0); // Step 0 is the Web Analyzer
  const [website, setWebsite] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formData, setFormData] = useState({
    whatWeDo: '',
    whatWeSell: '',
    targetCustomers: '',
    revenueModel: '',
    currentSituation: '',
    mainProblems: '',
    goals: ''
  });

  const handleAnalyzeWeb = async () => {
    if (!website.trim()) {
      setStep(1); // Skip if empty
      return;
    }
    
    setIsAnalyzing(true);
    
    try {
      const extractedData = await analyzeWebsiteWithGemini(website);
      
      setFormData(prev => ({
        ...prev,
        whatWeDo: extractedData.whatWeDo || '',
        whatWeSell: extractedData.whatWeSell || '',
        targetCustomers: extractedData.targetCustomers || '',
        revenueModel: extractedData.revenueModel || ''
      }));
    } catch (error: any) {
      console.error(error);
      alert('Error analizando la web: ' + (error.message || 'Problema desconocido. Verifica la consola o tu API Key.'));
    } finally {
      setIsAnalyzing(false);
      setStep(1); // Pasamos a los campos manuales para que revise y complete
    }
  };

  const handleNext = async () => {
    if (step < 7) {
      setStep(step + 1);
    } else {
      setIsSaving(true);
      try {
        const { user } = useStore.getState(); // Fetch latest user state
        const { error } = await supabase.from('business_contexts').insert([
          {
            user_id: user?.id,
            website,
            what_we_do: formData.whatWeDo,
            what_we_sell: formData.whatWeSell,
            target_customers: formData.targetCustomers,
            revenue_model: formData.revenueModel,
            current_situation: formData.currentSituation,
            main_problems: formData.mainProblems,
            goals: formData.goals
          }
        ]);

        if (error) {
          console.error('Error guardando en Supabase:', error);
          alert('Hubo un error al guardar. Revisa la consola o las políticas de RLS en Supabase.');
        }
      } catch (e) {
        console.error('Excepción al guardar:', e);
      } finally {
        setIsSaving(false);
        setBusinessContext({ ...formData, website });
      }
    }
  };

  const handleChange = (field: keyof typeof formData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const steps = [
    { key: 'whatWeDo', label: '¿Qué hace tu empresa?' },
    { key: 'whatWeSell', label: '¿Qué venden exactamente?' },
    { key: 'targetCustomers', label: '¿Quiénes son sus clientes?' },
    { key: 'revenueModel', label: '¿Cómo ganan dinero?' },
    { key: 'currentSituation', label: '¿Cuál es la situación actual?' },
    { key: 'mainProblems', label: '¿Cuáles son los principales problemas o cuellos de botella?' },
    { key: 'goals', label: '¿Cuáles son los objetivos a corto/mediano plazo?' },
  ] as const;

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#fafafa]">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-sm border border-gray-100 p-10 relative overflow-hidden">
        
        {isAnalyzing && (
          <div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-10 flex flex-col items-center justify-center">
            <Loader2 className="w-10 h-10 text-gray-900 animate-spin mb-4" />
            <h3 className="text-xl font-medium text-gray-900">Analizando el negocio...</h3>
            <p className="text-gray-500 mt-2">SecretarIA está extrayendo contexto de {website}</p>
          </div>
        )}

        <div className="flex items-center space-x-3 mb-10">
          <div className="w-10 h-10 bg-gray-900 rounded-lg flex items-center justify-center">
            <Briefcase className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-semibold tracking-tight">Ofi</span>
        </div>

        {step === 0 ? (
          <div className="mb-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <h2 className="text-3xl font-medium text-gray-900 mb-2">Comencemos con tu sitio web</h2>
            <p className="text-gray-500 mb-8">SecretarIA puede analizar tu web para entender más rápido a qué se dedica tu empresa.</p>
            
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Globe className="h-5 w-5 text-gray-400" />
              </div>
              <input
                type="url"
                autoFocus
                className="w-full pl-12 pr-4 py-4 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gray-900 focus:border-transparent outline-none transition-all text-lg"
                placeholder="https://tu-empresa.com"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAnalyzeWeb()}
              />
            </div>

            <div className="mt-8 flex items-center space-x-4">
              <button
                onClick={handleAnalyzeWeb}
                className="flex items-center space-x-2 bg-gray-900 text-white px-6 py-3 rounded-xl hover:bg-gray-800 transition-all font-medium"
              >
                <span>{website ? 'Analizar sitio web' : 'No tengo sitio web'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-8">
              <div className="text-sm font-medium text-gray-500 mb-2">Paso {step} de 7</div>
              <h2 className="text-3xl font-medium text-gray-900 mb-6">{steps[step - 1].label}</h2>
              
              <textarea
                autoFocus
                className="w-full p-4 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gray-900 focus:border-transparent outline-none transition-all resize-none h-40 text-lg"
                placeholder="Escribe aquí..."
                value={formData[steps[step - 1].key as keyof typeof formData]}
                onChange={(e) => handleChange(steps[step - 1].key as keyof typeof formData, e.target.value)}
              />
            </div>

            <div className="flex justify-between items-center">
              <div className="flex space-x-1">
                {steps.map((_, i) => (
                  <div 
                    key={i} 
                    className={`h-1.5 rounded-full transition-all ${i < step ? 'w-8 bg-gray-900' : 'w-4 bg-gray-200'}`}
                  />
                ))}
              </div>
              
              <button
                onClick={handleNext}
                disabled={!formData[steps[step - 1].key as keyof typeof formData].trim() || isSaving}
                className="flex items-center space-x-2 bg-gray-900 text-white px-6 py-3 rounded-xl hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium"
              >
                {isSaving && step === 7 ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : null}
                <span>{step === 7 ? (isSaving ? 'Guardando...' : 'Comenzar') : 'Siguiente'}</span>
                {!isSaving && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
