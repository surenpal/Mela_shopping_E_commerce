import { useEffect, useRef } from 'react';
import CartPanel from './CartPanel';

export default function CartDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  // The browser's own dialog keeps the keyboard inside and closes on Escape.
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="cart-title"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="drawer mr-0 ml-auto h-dvh max-h-none w-[min(460px,100%)] max-w-none text-ink"
    >
      <div className="flex h-full flex-col bg-white">
        <div className="flex items-center justify-between px-6 py-5">
          <h2 id="cart-title" className="text-[32px] leading-none font-bold tracking-[-0.045em]">
            Cart
          </h2>
          <button type="button" className="textlink" onClick={onClose}>
            Close
          </button>
        </div>
        <CartPanel />
      </div>
    </dialog>
  );
}
