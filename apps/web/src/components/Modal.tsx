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
        <dialog ref={ref} onCancel={closeModal} className="h-max w-1/2 rounded-lg bg-background">
            <div className="flex justify-between">
                {children}
                <button
                    onClick={closeModal}
                    aria-label="Close"
                    className="hover:bg-gray-200 hover:opacity-50 p-10 text-text hover:text-black"
                >
                    X
                </button>
            </div>
        </dialog>
    );
}

export default Modal;
