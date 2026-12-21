import { type ReactNode, useEffect, useRef } from 'react';

interface ModalProps {
    openModal: boolean;
    closeModal: () => void;
    children: ReactNode;
}

/** A native <dialog>: Escape closes it and focus stays inside while it's open. */
function Modal({ openModal, closeModal, children }: ModalProps) {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        if (openModal) ref.current?.showModal();
        else ref.current?.close();
    }, [openModal]);

    return (
        <dialog
            ref={ref}
            onCancel={closeModal}
            className="relative h-max max-h-[90vh] w-[min(95vw,56rem)] overflow-y-auto rounded-lg bg-background backdrop:bg-black/60"
        >
            <button
                onClick={closeModal}
                aria-label="Close"
                className="absolute right-3 top-3 rounded-md px-3 py-1 text-2xl text-text hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
                ×
            </button>
            <div className="pr-10">{children}</div>
        </dialog>
    );
}

export default Modal;
