"use client";

import { AnimatePresence, motion, useDragControls, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { errorMessage } from "@/lib/constants";
import { Button } from "./ui";
import { BackButton } from "./BackButton";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

function subscribeMobile(cb: () => void) {
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const mobileSnapshot = () => window.matchMedia("(max-width: 767px)").matches;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  busy?: boolean;
  size?: "sm" | "md" | "lg";
  variant?: "default" | "drawer";
  id?: string;
  mobileBack?: boolean;
  onBack?: () => void;
};

export function Dialog({ open, onClose, title, description, children, busy = false, size = "md", variant = "default", id, mobileBack = false, onBack }: DialogProps) {
  const mounted = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const mobile = useSyncExternalStore(subscribeMobile, mobileSnapshot, serverSnapshot);
  const reduce = useReducedMotion();
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const sheetDrag = useDragControls();
  const pointerDownOnBackdrop = useRef(false);
  const latest = useRef({ onClose, busy });

  // Keep the last content visible while the dialog animates out.
  const [retained, setRetained] = useState({ title, description, children });
  if (
    open &&
    (retained.title !== title || retained.description !== description || retained.children !== children)
  ) {
    setRetained({ title, description, children });
  }
  const content = open ? { title, description, children } : retained;

  useEffect(() => {
    latest.current = { onClose, busy };
  }, [onClose, busy]);

  useEffect(() => {
    if (!open || !mounted) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const site = document.querySelector<HTMLElement>(".ll-site");
    const previousInert = site?.inert ?? false;
    document.body.style.overflow = "hidden";
    if (site) site.inert = true;

    const panel = panelRef.current;
    const focusables = () =>
      Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
        (el) => el.getClientRects().length > 0 && !el.closest("[inert]"),
      );

    const initial =
      panel?.querySelector<HTMLElement>("[data-autofocus]") ??
      panel?.querySelector<HTMLElement>("[data-dialog-body] input:not([disabled]), [data-dialog-body] textarea:not([disabled]), [data-dialog-body] select:not([disabled])") ??
      panel;
    initial?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (!latest.current.busy) latest.current.onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      const current = panelRef.current;
      if (!current) return;
      if (items.length === 0) {
        event.preventDefault();
        current.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === current || !current.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !current.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    }

    function onFocusIn(event: FocusEvent) {
      const current = panelRef.current;
      if (!current || !(event.target instanceof Node)) return;
      if (current.contains(event.target)) return;
      // Allow users to reach toast notifications while a dialog is open.
      if (event.target instanceof Element && event.target.closest("[data-sileo-viewport], [data-media-lightbox], [data-user-preview]")) return;
      (focusables()[0] ?? current).focus({ preventScroll: true });
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
      document.body.style.overflow = previousOverflow;
      if (site) site.inert = previousInert;
      if (previousFocus && previousFocus.isConnected && previousFocus !== document.body) {
        previousFocus.focus({ preventScroll: true });
      } else {
        const main = document.querySelector<HTMLElement>("main");
        if (main) {
          main.setAttribute("tabindex", "-1");
          main.focus({ preventScroll: true });
        }
      }
    };
  }, [open, mounted]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="dialog-overlay"
          className="ll-dialog-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: "none" }}
          transition={{ duration: reduce ? 0 : 0.18 }}
          onPointerDown={(event) => {
            pointerDownOnBackdrop.current = event.target === event.currentTarget;
          }}
          onClick={(event) => {
            if (pointerDownOnBackdrop.current && event.target === event.currentTarget && !busy) onClose();
            pointerDownOnBackdrop.current = false;
          }}
        >
          <motion.div
            ref={panelRef}
            drag={mobile && !reduce && !busy ? "y" : false}
            dragListener={false}
            dragControls={sheetDrag}
            onPointerDown={(event) => {
              if (!mobile || reduce || busy) return;
              const target = event.target;
              if (!(target instanceof Element) || !panelRef.current?.contains(target)) return;
              if (target.closest("[data-media-gesture], [data-media-lightbox], [data-user-preview], input, textarea, select")) return;
              if (variant === "drawer" && (!target.closest("[data-drawer-drag]") || target.closest("button"))) return;
              sheetDrag.start(event);
            }}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={(_, info) => {
              if (mobile && !busy && (info.offset.y > 110 || info.velocity.y > 600)) onClose();
            }}
            id={id}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={content.description ? descriptionId : undefined}
            aria-busy={busy || undefined}
            data-notifications={title === "Notifications" ? "true" : undefined}
            tabIndex={-1}
            className={`ll-dialog ${variant === "drawer" ? "ll-nav-drawer rounded-t-2xl" : ""} ${mobile ? "ll-dialog-sheet" : ""} ${size === "sm" ? "max-w-md" : size === "lg" ? "max-w-4xl" : "max-w-lg"}`}
            initial={reduce ? false : mobile ? { y: "100%" } : { opacity: 0, y: 14, scale: 0.97 }}
            animate={mobile ? { y: 0, opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : mobile ? { y: "100%" } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: mobile ? 380 : 420, damping: mobile ? 38 : 34 }}
          >
            {mobile && (
              <div className="ll-sheet-handle" data-drawer-drag aria-hidden="true">
                <span />
              </div>
            )}
            <div className={"ll-dialog-heading flex items-start justify-between gap-4 border-b border-rule px-5 py-4 sm:px-6" + (mobileBack ? " ll-dialog-heading-back" : "")} data-drawer-drag>
              {mobileBack && (
                <div className="ll-dialog-back md:hidden">
                  <BackButton onClick={onBack ?? onClose} disabled={busy} />
                  {onBack && (
                    <button
                      type="button"
                      onClick={onClose}
                      disabled={busy}
                      aria-label="Close dialog"
                      className="inline-flex h-10 w-10 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-full border border-rule bg-panel text-ink-2 transition-colors hover:border-rule-hi hover:text-ink active:scale-[0.97] motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
              <div className="min-w-0">
                <h2 id={titleId} className="font-display break-words text-2xl leading-[1.2] text-ink">
                  {content.title}
                </h2>
                {content.description && (
                  <div id={descriptionId} className="mt-2 text-sm leading-relaxed text-ink-2">
                    {content.description}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label="Close dialog"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-rule bg-panel text-ink-2 transition-colors hover:border-rule-hi hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div data-dialog-body className="px-5 py-5 sm:px-6">
              {content.children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export type Confirmation = {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Rejects when the action fails; the dialog stays open and shows the error. */
  onConfirm: () => Promise<void>;
};

export function useConfirmDialog() {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);

  function ask(next: Confirmation) {
    if (lock.current) return;
    setError(null);
    setConfirmation(next);
  }

  function close() {
    if (lock.current) return;
    setConfirmation(null);
    setError(null);
  }

  async function confirm() {
    if (!confirmation || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await confirmation.onConfirm();
      setConfirmation(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const dialog = (
    <Dialog
      open={confirmation !== null}
      onClose={close}
      title={confirmation?.title ?? ""}
      description={confirmation?.description}
      busy={busy}
      size="sm"
    >
      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-bad-border bg-bad-bg px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={close} disabled={busy} autoFocus>
          {confirmation?.cancelLabel ?? "Keep as is"}
        </Button>
        <Button variant={confirmation?.danger ? "danger" : "primary"} onClick={confirm} loading={busy}>
          {confirmation?.confirmLabel}
        </Button>
      </div>
    </Dialog>
  );

  return { ask, dialog };
}
