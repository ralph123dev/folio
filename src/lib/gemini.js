import { supabase } from '../supabaseClient';

export const AVAILABLE_MODELS = [
    { id: 'gemini-3.5-flash-lite', label: 'Modèle Rapide (Recommandé)', description: 'Ultra-rapide, très stable' },
    { id: 'gemini-3.6-flash', label: 'Modèle Avancé 3.6', description: 'Raisonnement approfondi' },
];
const DEFAULT_MODEL = AVAILABLE_MODELS[0].id;
export const analyzePortfolioWithGemini = async ({ portfolioUrl, name, profession, description, selectedModel = DEFAULT_MODEL }) => {
    const { data, error } = await supabase.functions.invoke('gemini-analysis', {
        body: {
            portfolioUrl,
            name,
            profession,
            description,
            selectedModel,
        },
    });

    if (error) {
        let message = error.message;
        if (error.context instanceof Response) {
            const responseBody = await error.context.json().catch(() => null);
            message = responseBody?.error || responseBody?.message || message;
        }
        throw new Error(message || "Impossible d'effectuer l'analyse Gemini.");
    }

    if (data?.error) {
        throw new Error(data.error);
    }

    return data;
};
