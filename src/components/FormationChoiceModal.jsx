import { useEffect } from 'react';

export default function FormationChoiceModal({ onClose, onDeveloper, onFreelancer }) {
    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    return (
        <div
            className="modal d-block"
            role="dialog"
            aria-modal="true"
            aria-labelledby="formation-choice-title"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
            style={{ backgroundColor: 'rgba(25, 28, 42, 0.62)' }}
        >
            <div className="modal-dialog modal-dialog-centered modal-lg">
                <div className="modal-content border-0 shadow-lg">
                    <div className="modal-header border-0 pb-0">
                        <div>
                            <p className="text-uppercase small fw-bold text-primary mb-2">Formation</p>
                            <h2 className="modal-title fs-3 font-serif" id="formation-choice-title">
                                Quel parcours choisis-tu ?
                            </h2>
                        </div>
                        <button
                            type="button"
                            className="btn-close"
                            aria-label="Fermer"
                            onClick={onClose}
                        />
                    </div>
                    <div className="modal-body pt-3 pb-4">
                        <div className="row g-3">
                            <div className="col-12 col-md-6">
                                <button
                                    type="button"
                                    className="btn btn-outline-custom w-100 h-100 p-4 text-start"
                                    onClick={onDeveloper}
                                >
                                    <span className="d-block fs-5 fw-bold mb-2">Devenir Développeur</span>
                                    <span className="d-block small text-body-custom">
                                        Crée ton compte ou retrouve ton tableau de bord.
                                    </span>
                                </button>
                            </div>
                            <div className="col-12 col-md-6">
                                <button
                                    type="button"
                                    className="btn btn-outline-custom w-100 h-100 p-4 text-start"
                                    onClick={onFreelancer}
                                >
                                    <span className="d-block fs-5 fw-bold mb-2">Devenir Freelancer</span>
                                    <span className="d-block small text-body-custom">
                                        Découvre l’espace dédié aux freelancers.
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}