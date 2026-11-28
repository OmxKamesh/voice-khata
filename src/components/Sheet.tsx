import type { ReactNode } from "react";

export function Sheet({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose?: () => void;
}) {
  return (
    <div className="backdrop" role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} data-testid="confirm-sheet">
        <div className="sheet-handle" />
        <h2>{title}</h2>
        {children}
        {onClose ? (
          <button type="button" className="btn ghost wide" onClick={onClose}>
            {title}
          </button>
        ) : null}
      </div>
    </div>
  );
}
