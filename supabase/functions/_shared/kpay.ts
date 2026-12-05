import { KpayClient } from "npm:kpay-sdk@1.0.1";
import { createClient } from "npm:@supabase/supabase-js@2";
import { isAllowedOrigin } from "./cors.ts";

export class KpayDepositError extends Error {
    status: number;

    constructor(message: string, status = 500) {
        super(message);
        this.name = "KpayDepositError";
        this.status = status;
    }
}

export const getKpayClient = () => {
    const apiKey = Deno.env.get("api_key") || Deno.env.get("KPAY_API_KEY");
    const secretKey = Deno.env.get("secret_key") || Deno.env.get("KPAY_SECRET_KEY");
    if (!apiKey || !secretKey) {
        throw new KpayDepositError("Les identifiants KPay ne sont pas configurés sur le serveur.", 500);
    }

    return new KpayClient({
        baseUrl: Deno.env.get("KPAY_BASE_URL") || "https://admin.kpay.site",
        apiKey,
        secretKey,
    });
};

export const getAuthenticatedUser = async (req: Request) => {
    const authorization = req.headers.get("Authorization");
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) {
        throw new KpayDepositError("Connexion requise pour effectuer ce dépôt.", 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !anonKey) {
        throw new KpayDepositError("La configuration Supabase serveur est incomplète.", 500);
    }

    const authClient = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await authClient.auth.getUser(token);
    if (error || !data.user) {
        throw new KpayDepositError("La session a expiré. Reconnecte-toi puis réessaie.", 401);
    }
    return data.user;
};

export const getAdminClient = async () => {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
        throw new KpayDepositError("La configuration Supabase serveur est incomplète.", 500);
    }

    return createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
};

export const getAppOrigin = (req: Request) => {
    const origin = req.headers.get("Origin");
    if (!origin) {
        throw new KpayDepositError("Origine de l’application absente.", 400);
    }
    let parsedOrigin: URL;
    try {
        parsedOrigin = new URL(origin);
    } catch {
        throw new KpayDepositError("Origine de l’application invalide.", 400);
    }

    const originValue = parsedOrigin.origin;
    if (!isAllowedOrigin(originValue)) {
        throw new KpayDepositError("Cette origine n’est pas autorisée pour les retours KPay.", 403);
    }

    const configuredAppUrl = Deno.env.get("FOLIO_APP_URL");
    if (configuredAppUrl) {
        let configuredOrigin: string;
        try {
            configuredOrigin = new URL(configuredAppUrl).origin;
        } catch {
            throw new KpayDepositError("FOLIO_APP_URL est invalide.", 500);
        }
        if (configuredOrigin !== originValue) {
            throw new KpayDepositError("Cette origine n’est pas autorisée pour les retours KPay.", 403);
        }
    }

    return originValue;
};
