import { getAdminClient, getAuthenticatedUser, getKpayClient, KpayDepositError } from "../_shared/kpay.ts";
import { getCorsHeaders, handlePreflight } from "../_shared/cors.ts";

const jsonResponse = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
});

const normalizeStatus = (status: unknown) => String(status || "PENDING").toUpperCase();

Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS")
        return handlePreflight(req);
    if (req.method !== "POST")
        return jsonResponse(req, { error: "Méthode non autorisée." }, 405);

    try {
        const user = await getAuthenticatedUser(req);
        const body = await req.json().catch(() => null);
        const orderId = typeof body?.orderId === "string" ? body.orderId : "";
        if (!/^[\da-f-]{36}$/i.test(orderId)) {
            return jsonResponse(req, { error: "Identifiant de dépôt invalide." }, 400);
        }

        const admin = await getAdminClient();
        const { data: transaction, error: transactionError } = await admin
            .from("payment_transactions")
            .select("order_id, user_id, provider_reference, amount, status, balance_credited")
            .eq("order_id", orderId)
            .eq("user_id", user.id)
            .eq("provider", "kpay")
            .maybeSingle();
        if (transactionError)
            throw transactionError;
        if (!transaction)
            return jsonResponse(req, { error: "Dépôt introuvable." }, 404);
        if (transaction.status === "completed" && transaction.balance_credited) {
            return jsonResponse(req, { status: "completed" });
        }
        if (transaction.status === "failed" || transaction.status === "refunded") {
            return jsonResponse(req, { status: transaction.status });
        }
        if (!transaction.provider_reference) {
            return jsonResponse(req, { status: "pending" });
        }

        const payment = await getKpayClient().getPayment(transaction.provider_reference);
        const providerStatus = normalizeStatus(payment.status);
        const returnedAmount = Number(payment.amount);
        const returnedOrderId = typeof payment.externalId === "string"
            ? payment.externalId
            : typeof payment.external_id === "string"
                ? payment.external_id
                : null;
        if (returnedOrderId && returnedOrderId !== orderId) {
            console.error("La référence externe du dépôt KPay ne correspond pas à la commande.");
            return jsonResponse(req, { error: "Les informations du dépôt ne correspondent pas." }, 409);
        }

        let status = "pending";
        if (providerStatus === "COMPLETED") {
            if (!Number.isFinite(returnedAmount) || returnedAmount !== Number(transaction.amount)) {
                console.error("Le montant confirmé par KPay ne correspond pas au dépôt enregistré.");
                return jsonResponse(req, { error: "Le montant confirmé par KPay ne correspond pas au dépôt." }, 409);
            }
            status = "completed";
        } else if (["FAILED", "CANCELLED", "EXPIRED"].includes(providerStatus)) {
            status = "failed";
        } else if (providerStatus === "REFUNDED") {
            status = "refunded";
        }

        if (status !== "pending") {
            const { error: finalizeError } = await admin.rpc("finalize_payment", {
                payment_reference: transaction.provider_reference,
                payment_status: status,
                payment_payload: payment,
            });
            if (finalizeError)
                throw finalizeError;
        }

        return jsonResponse(req, { status });
    } catch (error) {
        const status = error instanceof KpayDepositError ? error.status : 502;
        const message = error instanceof KpayDepositError
            ? error.message
            : "KPay n’a pas pu vérifier le dépôt. Réessaie dans quelques instants.";
        console.error("Erreur de vérification du dépôt KPay:", {
            status,
            message,
            providerMessage: error instanceof Error ? error.message : undefined,
        });
        return jsonResponse(req, { error: message }, status);
    }
});
