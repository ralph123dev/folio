import { useState } from 'react';

const MIN_DEPOSIT = 150;
const MAX_DEPOSIT = 300000;

export default function QuickDepositModal({ onClose, onSubmit, returnStatus, onCheckStatus, checking }) {
    const [amount, setAmount] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (event) => {
        event.preventDefault();
        const numericAmount = Number(amount);
        if (!Number.isInteger(numericAmount) || numericAmount < MIN_DEPOSIT || numericAmount > MAX_DEPOSIT) {
            setError(`Entre un montant entier compris entre ${MIN_DEPOSIT.toLocaleString('fr-FR')} et ${MAX_DEPOSIT.toLocaleString('fr-FR')} F CFA.`);
            return;
        }

        setSubmitting(true);
        setError('');
        try {
            await onSubmit(numericAmount);
        }
        catch (submitError) {
            setError(submitError.message || 'Impossible de démarrer le dépôt.');
        }
        finally {
            setSubmitting(false);
        }
    };

    const handleCheckStatus = async () => {
        setError('');
        await onCheckStatus(returnStatus.orderId);
    };

    const statusMessage = {
        checking: 'Vérification du dépôt auprès de KPay…',
        pending: 'Le paiement est en attente de confirmation par KPay.',
        completed: 'Dépôt confirmé : ton solde a été crédité.',
        failed: 'Le paiement n’a pas abouti. Aucun montant n’a été ajouté à ton solde.',
        refunded: 'KPay indique que ce paiement a été remboursé.',
        error: returnStatus?.message || 'Le statut du paiement n’a pas pu être vérifié.',
    }[returnStatus?.status];
    const statusClass = returnStatus?.status === 'completed'
        ? 'alert-success'
        : returnStatus?.status === 'failed' || returnStatus?.status === 'refunded'
            ? 'alert-warning'
            : returnStatus?.status === 'error'
                ? 'alert-danger'
                : 'alert-info';

    return (
        <div
            className="modal fade show d-block"
            tabIndex="-1"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-deposit-title"
            style={{ backgroundColor: 'rgba(38, 33, 92, 0.45)', backdropFilter: 'blur(4px)', zIndex: 2050 }}
            onClick={(event) => {
                if (event.target === event.currentTarget)
                    onClose();
            }}
        >
            <div className="modal-dialog modal-dialog-centered" role="document">
                <div className="modal-content border-0 shadow" style={{ borderRadius: '16px' }}>
                    <div className="modal-header border-0 px-4 pt-4 pb-0">
                        <h5 id="quick-deposit-title" className="modal-title font-serif fw-bold text-title">
                            <i className="bi bi-wallet2 me-2" />
                            Dépôt Rapide
                        </h5>
                        <button type="button" className="btn-close" onClick={onClose} aria-label="Fermer" />
                    </div>
                    <div className="modal-body px-4 py-4">
                        {statusMessage && (
                            <div className={`alert ${statusClass} py-2`} role="status">
                                {statusMessage}
                            </div>
                        )}
                        {returnStatus?.orderId && returnStatus.status !== 'completed' && returnStatus.status !== 'failed' && returnStatus.status !== 'refunded' && (
                            <button
                                type="button"
                                className="btn btn-outline-custom w-100 mb-3"
                                onClick={handleCheckStatus}
                                disabled={checking}
                            >
                                {checking ? 'Vérification…' : 'Vérifier le statut du dépôt'}
                            </button>
                        )}
                        {!returnStatus?.orderId && (
                            <form onSubmit={handleSubmit}>
                                <label htmlFor="quick-deposit-amount" className="form-label fw-semibold text-title">
                                    Montant du dépôt (F CFA)
                                </label>
                                <input
                                    id="quick-deposit-amount"
                                    type="number"
                                    className="form-control form-control-lg"
                                    min={MIN_DEPOSIT}
                                    max={MAX_DEPOSIT}
                                    step="1"
                                    inputMode="numeric"
                                    value={amount}
                                    onChange={(event) => setAmount(event.target.value)}
                                    placeholder="Ex. 1 000"
                                    required
                                    disabled={submitting}
                                    aria-describedby="quick-deposit-help"
                                />
                                <div id="quick-deposit-help" className="form-text mb-3">
                                    Entre {MIN_DEPOSIT.toLocaleString('fr-FR')} et {MAX_DEPOSIT.toLocaleString('fr-FR')} F CFA. Tu seras redirigé vers KPay pour finaliser le paiement.
                                </div>
                                {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
                                <button type="submit" className="btn btn-primary-custom w-100 py-2" disabled={submitting}>
                                    {submitting ? 'Préparation du paiement…' : 'Continuer avec KPay'}
                                </button>
                            </form>
                        )}
                    </div>
                    <div className="modal-footer border-0 px-4 pb-4 pt-0">
                        <button type="button" className="btn btn-link text-muted text-decoration-none" onClick={onClose}>
                            Fermer
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
