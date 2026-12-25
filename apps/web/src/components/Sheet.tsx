import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useI18n } from "../i18n";

/** Choices over the page: from the bottom on a phone, in the middle on a wide screen. */
export function Sheet({ title, small = false, onClose, children, footer }: { title: string; /** For a few choices, always in the middle. */ small?: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    // No choice looks taken beforehand.
    dialog.focus({ preventScroll: true });
    // Closing it, and not only taking it away, gives the focus back to what opened it.
    return () => dialog.close();
  }, []);
  return (
    <dialog className={small ? "question" : "sheet choosing"} ref={ref} aria-label={title} tabIndex={-1} onCancel={(e) => { e.preventDefault(); onClose(); }}
      // Only the dimmed page around it belongs to the dialog itself.
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div>
        <div className="question-head">
          <div><h2>{title}</h2></div>
          <button type="button" className="icon" aria-label={t.phone.close} onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </div>
        {children}
      </div>
      {footer && <div className="choosing-foot">{footer}</div>}
    </dialog>
  );
}
