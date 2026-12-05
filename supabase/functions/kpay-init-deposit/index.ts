import { KpayError } from "npm:kpay-sdk@1.0.1";
import { getAdminClient, getAppOrigin, getAuthenticatedUser, getKpayClient, KpayDepositError } from "../_shared/kpay.ts";
import { getCorsHeaders, handlePreflight } from "../_shared/cors.ts";

const MIN_DEPOSIT = 150;
const MAX_DEPOSIT = 300000;

const jsonResponse = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
});

Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS")
        return handlePreflight(req);
    if (req.method !== "POST")
        return jsonResponse(req, { error: "Méthode non autorisée." }, 405);

    try {
        const user = await getAuthenticatedUser(req);
        const body = await req.json().catch(() => null);
        const amount = Number(body?.amount);
        if (!Number.isSafeInteger(amount) || amount < MIN_DEPOSIT || amount > MAX_DEPOSIT) {
            return jsonResponse(req, {
                error: `Le montant doit être un nombre entier compris entre ${MIN_DEPOSIT} et ${MAX_DEPOSIT} F CFA.`,
            }, 400);
        }

        const appOrigin = getAppOrigin(req);
        const orderId = crypto.randomUUID();
        const admin = await getAdminClient();
        const { error: insertError } = await admin.from("payment_transactions").insert({
            user_id: user.id,
            order_id: orderId,
            amount,
            status: "pending",
            provider: "kpay",
        });
        if (insertError) {
            console.error("Impossible de créer le suivi du dépôt KPay:", insertError.message);
            return jsonResponse(req, { error: "Impossible de préparer le dépôt. Réessaie plus tard." }, 500);
        }
        const markAsFailed = async () => {
            const { error } = await admin
                .from("payment_transactions")
                .update({ status: "failed" })
                .eq("order_id", orderId);
            if (error) {
                console.error("Impossible de mettre à jour le statut du dépôt KPay:", error.message);
                throw new KpayDepositError("Le statut du dépôt n’a pas pu être enregistré.", 500);
            }
        };

        let payment;
        try {
            payment = await getKpayClient().initPayment({
                amount,
                externalId: orderId,
                description: "Dépôt sur le compte Folio",
                returnUrl: `${appOrigin}/?kpay_order=${encodeURIComponent(orderId)}`,
                cancelUrl: `${appOrigin}/?kpay_cancelled=${encodeURIComponent(orderId)}`,
            });
        } catch (error) {
            await markAsFailed();
            throw error;
        }

        const paymentId = typeof payment.id === "string" ? payment.id : "";
        let gatewayUrl: URL;
        try {
            gatewayUrl = new URL(typeof payment.gatewayUrl === "string" ? payment.gatewayUrl : "");
        } catch {
            await markAsFailed();
            return jsonResponse(req, { error: "KPay n’a pas renvoyé de lien de paiement valide." }, 502);
        }
        if (!paymentId || gatewayUrl.protocol !== "https:" ||
            !(gatewayUrl.hostname === "kpay.site" || gatewayUrl.hostname.endsWith(".kpay.site"))) {
            await markAsFailed();
            return jsonResponse(req, { error: "KPay n’a pas renvoyé une référence et un lien de paiement sécurisés." }, 502);
        }

        const { error: updateError } = await admin
            .from("payment_transactions")
            .update({
                provider_reference: paymentId,
                provider_payload: payment,
            })
            .eq("order_id", orderId)
            .eq("user_id", user.id);
        if (updateError) {
            console.error("Impossible d’enregistrer la référence du dépôt KPay:", updateError.message);
            return jsonResponse(req, { error: "Le paiement a été créé mais son suivi n’a pas pu être enregistré." }, 500);
        }

        return jsonResponse(req, {
            orderId,
            amount,
            gatewayUrl: gatewayUrl.toString(),
        });
    } catch (error) {
        const providerStatus = error instanceof KpayError ? error.status : undefined;
        const status = error instanceof KpayDepositError ? error.status : 502;
        let message = error instanceof KpayDepositError
            ? error.message
            : "KPay n’a pas pu préparer le paiement. Réessaie plus tard.";
        if (error instanceof KpayError) {
            if (providerStatus === 401 || providerStatus === 403) {
                message = "KPay a refusé les identifiants de test (HTTP " + providerStatus + "). Vérifie que api_key et secret_key correspondent au même compte KPay.";
            } else if (providerStatus === 400 || providerStatus === 422) {
                message = "KPay a refusé les paramètres du dépôt (HTTP " + providerStatus + "). Vérifie les exigences de ton compte et consulte les logs de la fonction.";
            } else if (providerStatus) {
                message = "KPay a refusé ou n’a pas pu traiter le dépôt (HTTP " + providerStatus + "). Consulte les logs de la fonction pour le détail.";
            } else {
                message = "Impossible de joindre l’API KPay. Vérifie la configuration du service puis consulte les logs de la fonction.";
            }
        }
        console.error("Erreur d’initialisation du dépôt KPay:", {
            status,
            providerStatus,
            providerMessage: error instanceof Error ? error.message : undefined,
        });
        return jsonResponse(req, { error: message }, status);
    }
});
