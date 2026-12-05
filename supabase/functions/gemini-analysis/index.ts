import { getCorsHeaders, handlePreflight } from "../_shared/cors.ts";

const ALLOWED_MODELS = new Set([
    "gemini-3.5-flash-lite",
    "gemini-3.6-flash",
]);

const jsonResponse = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return handlePreflight(req);
    if (req.method !== "POST") return jsonResponse(req, { error: "Méthode non autorisée." }, 405);

    const apiKey = Deno.env.get("GEMINI_API_KEY")?.trim();
    if (!apiKey) {
        return jsonResponse(req, {
            error: "Gemini n'est pas configuré. Ajoutez le secret GEMINI_API_KEY dans Supabase Edge Functions puis redéployez cette fonction.",
        }, 503);
    }

    try {
        const body = await req.json();
        const portfolioUrl = typeof body.portfolioUrl === "string" ? body.portfolioUrl.slice(0, 500) : "";
        const name = typeof body.name === "string" ? body.name.slice(0, 200) : "Professionnel Folio";
        const profession = typeof body.profession === "string" ? body.profession.slice(0, 200) : "Services web & tech";
        const description = typeof body.description === "string" ? body.description.slice(0, 2000) : "";
        const requestedModel = typeof body.selectedModel === "string" ? body.selectedModel : "";
        const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : "gemini-3.5-flash-lite";

        const prompt = `Tu es un expert SEO, UX/UI et marketing digital pour les freelances.
Analyse les informations du portfolio ci-dessous et retourne un rapport en JSON strict, sans markdown, avec exactement les champs score (nombre de 0 à 100), diagnostic (2 à 3 phrases), strengths (tableau de 3 points), weaknesses (tableau de 2 points), recommendations (tableau de 3 recommandations) et headCode (code HTML SEO avec title, meta description, robots, viewport, Open Graph et canonical).

Nom : ${name || "Professionnel Folio"}
Métier : ${profession || "Services web & tech"}
URL : ${portfolioUrl || "non renseignée"}
Description : ${description || "non renseignée"}`;

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: "application/json" },
            }),
        });

        const responseBody = await response.json().catch(() => ({}));
        if (!response.ok) {
            const providerMessage = responseBody.error?.message || "Erreur inconnue du service Gemini.";
            const isInvalidKey = /api key not valid|invalid api key|api_key_invalid/i.test(providerMessage);
            console.error("Échec de l'appel Gemini:", response.status, providerMessage);
            return jsonResponse(req, {
                error: isInvalidKey
                    ? "La clé Gemini configurée dans Supabase est invalide ou révoquée. Remplacez le secret GEMINI_API_KEY par une clé active."
                    : `Gemini a refusé la requête (${response.status}). Vérifiez le modèle et les quotas de votre compte.`,
            }, isInvalidKey ? 503 : 502);
        }

        const text = responseBody.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof text !== "string" || !text.trim()) {
            return jsonResponse(req, { error: "Gemini a renvoyé une réponse vide." }, 502);
        }

        const cleanedText = text.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
        try {
            return jsonResponse(req, JSON.parse(cleanedText));
        }
        catch {
            console.error("Gemini a renvoyé un JSON invalide.");
            return jsonResponse(req, { error: "La réponse de Gemini n'a pas pu être lue. Réessayez." }, 502);
        }
    }
    catch (error) {
        console.error("Erreur de la fonction Gemini:", error);
        return jsonResponse(req, { error: "Impossible d'effectuer l'analyse Gemini pour le moment." }, 500);
    }
});