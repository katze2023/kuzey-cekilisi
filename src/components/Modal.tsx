import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Module-level modal stack & reference-counted body scroll lock so nested modals
 * (e.g. AccountSettingsModal -> CloseAccountConfirmModal) coordinate Escape,
 * backdrop dismiss, and scroll position restoration cleanly.
 */
const activeModalStack: symbol[] = [];
let bodyLockCount = 0;
let savedScrollY = 0;
let savedBodyStyles: {
  position: string;
  top: string;
  left: string;
  right: string;
  width: string;
  overflow: string;
  paddingRight: string;
} | null = null;

function isTopModal(modalId: symbol): boolean {
  return activeModalStack.length > 0 && activeModalStack[activeModalStack.length - 1] === modalId;
}

function lockBodyScroll(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  bodyLockCount += 1;
  if (bodyLockCount > 1) return;

  savedScrollY = window.scrollY || window.pageYOffset || 0;
  const body = document.body;
  const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);

  savedBodyStyles = {
    position: body.style.position,
    top: body.style.top,
    left: body.style.left,
    right: body.style.right,
    width: body.style.width,
    overflow: body.style.overflow,
    paddingRight: body.style.paddingRight,
  };

  body.style.position = 'fixed';
  body.style.top = `-${savedScrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  body.style.overflow = 'hidden';
  if (scrollbarWidth > 0) {
    body.style.paddingRight = `${scrollbarWidth}px`;
  }
}

function unlockBodyScroll(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (bodyLockCount === 0) return;
  bodyLockCount -= 1;
  if (bodyLockCount > 0) return;

  const body = document.body;
  if (savedBodyStyles) {
    body.style.position = savedBodyStyles.position;
    body.style.top = savedBodyStyles.top;
    body.style.left = savedBodyStyles.left;
    body.style.right = savedBodyStyles.right;
    body.style.width = savedBodyStyles.width;
    body.style.overflow = savedBodyStyles.overflow;
    body.style.paddingRight = savedBodyStyles.paddingRight;
    savedBodyStyles = null;
  }

  window.scrollTo({ top: savedScrollY, left: 0, behavior: 'instant' as ScrollBehavior });
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
  ariaLabelledBy?: string;
  ariaLabel?: string;
  testId?: string;
  /** Disable closing via backdrop click or Escape (e.g. while submitting/deleting). */
  closeDisabled?: boolean;
  /** Backdrop z-index Tailwind class (default: z-50; nested confirm modals can use z-60). */
  zIndexClass?: string;
  /** Backdrop opacity/blur customization (default: bg-slate-950/60 backdrop-blur-xs). */
  backdropClassName?: string;
  /** Wrapper width constraint (e.g. max-w-md, max-w-lg, max-w-2xl). */
  maxWidthClass?: string;
  /** Optional classes applied to the scrollable dialog content wrapper. */
  panelClassName?: string;
}

/**
 * Shared accessible viewport-anchored Modal rendered into document.body via createPortal.
 * - Immune to ancestor CSS transform / scale / backdrop-filter containing blocks.
 * - Uses 100dvh (with 100vh fallback) + visualViewport tracking so mobile virtual keyboards
 *   never hide inputs or submit buttons.
 * - Includes safe-area-inset-* padding, reference-counted body scroll lock preserving
 *   scroll position, Escape dismissal, Tab focus trap, and trigger focus restoration.
 */
export function Modal({
  isOpen,
  onClose,
  children,
  ariaLabelledBy,
  ariaLabel,
  testId,
  closeDisabled = false,
  zIndexClass = 'z-50',
  backdropClassName = 'bg-slate-950/60 backdrop-blur-xs',
  maxWidthClass = 'max-w-md',
  panelClassName = '',
}: ModalProps) {
  const modalIdRef = useRef<symbol>(Symbol('modal'));
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  const [viewportMetrics, setViewportMetrics] = useState<{
    height: number;
    offsetTop: number;
  } | null>(null);

  onCloseRef.current = onClose;
  closeDisabledRef.current = closeDisabled;

  // Register modal in stack, lock body scroll, manage focus enter/restore
  useEffect(() => {
    if (!isOpen) return;

    const activeEl = document.activeElement;
    previousFocusRef.current = activeEl instanceof HTMLElement ? activeEl : null;

    const modalId = modalIdRef.current;
    activeModalStack.push(modalId);
    lockBodyScroll();

    // Move focus into the dialog container without triggering mobile soft keyboard
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      panel.focus({ preventScroll: true });
    }

    return () => {
      const idx = activeModalStack.lastIndexOf(modalId);
      if (idx !== -1) {
        activeModalStack.splice(idx, 1);
      }
      unlockBodyScroll();

      // Restore focus to the button/element that opened this modal
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        prev.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  // Keyboard handling: Escape to close + Tab / Shift+Tab focus trap
  useEffect(() => {
    if (!isOpen) return;
    const modalId = modalIdRef.current;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTopModal(modalId)) return;

      if (event.key === 'Escape') {
        if (!closeDisabledRef.current) {
          event.preventDefault();
          event.stopPropagation();
          onCloseRef.current();
        }
        return;
      }

      if (event.key === 'Tab') {
        const panel = panelRef.current;
        if (!panel) return;
        const focusables = getFocusableElements(panel);
        if (focusables.length === 0) {
          event.preventDefault();
          panel.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (!active || !panel.contains(active)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
          return;
        }
        if (event.shiftKey && (active === first || active === panel)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen]);

  // Track visualViewport so virtual keyboard resize keeps inputs & action buttons visible
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) {
      setViewportMetrics(null);
      return;
    }

    const syncViewport = () => {
      setViewportMetrics({
        height: Math.round(vv.height),
        offsetTop: Math.max(0, Math.round(vv.offsetTop)),
      });
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      setViewportMetrics(null);
    };
  }, [isOpen]);

  // Keep focused form inputs smoothly visible inside the modal when mobile keyboard appears
  useEffect(() => {
    if (!isOpen) return;
    const panel = panelRef.current;
    if (!panel) return;

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        window.setTimeout(() => {
          if (typeof target.scrollIntoView === 'function') {
            target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }
        }, 120);
      }
    };

    panel.addEventListener('focusin', handleFocusIn);
    return () => panel.removeEventListener('focusin', handleFocusIn);
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const backdropStyle: CSSProperties = viewportMetrics
    ? {
        top: `${viewportMetrics.offsetTop}px`,
        height: `${viewportMetrics.height}px`,
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
      }
    : {
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
      };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabel}
      data-testid={testId}
      style={backdropStyle}
      className={`modal-viewport-overlay fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center ${backdropClassName} overflow-hidden`}
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          isTopModal(modalIdRef.current) &&
          !closeDisabled
        ) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`relative w-full ${maxWidthClass} max-h-full overflow-y-auto overscroll-contain focus:outline-none rounded-t-3xl sm:rounded-3xl ${panelClassName}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
