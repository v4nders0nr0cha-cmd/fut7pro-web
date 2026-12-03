"use client";

import {
  type ReactNode,
  type RefObject,
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from "lucide-react";
import helpStyles from "./Fut7DialogHelp.module.css";

export type DialogHelp = { title: string; content: ReactNode };
const HelpContext = createContext<{ id: string; open: boolean; toggle: () => void } | null>(null);

export function DialogHelpToggle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const help = useContext(HelpContext);
  if (!help) return null;
  return (
    <button
      type="button"
      className={className}
      aria-controls={help.id}
      aria-expanded={help.open}
      onClick={help.toggle}
    >
      {children}
    </button>
  );
}

export type Fut7DialogTone = "default" | "warning" | "destructive" | "success";

function restoreOpenerFocus(opener: HTMLElement | null) {
  if (!opener?.isConnected) return;
  if (!opener.matches(":disabled")) {
    opener.focus();
    return;
  }
  // A financial refresh may temporarily disable the opener while the dialog closes.
  // Wait for that control only; never take focus back after another user interaction.
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timeout);
    document.removeEventListener("pointerdown", stop, true);
    document.removeEventListener("keydown", stop, true);
    document.removeEventListener("focusin", stop, true);
  };
  const observer = new MutationObserver(() => {
    if (!opener.isConnected) return stop();
    if (!opener.matches(":disabled")) {
      stop();
      opener.focus();
    }
  });
  const timeout = window.setTimeout(stop, 10000);
  observer.observe(opener, { attributes: true, attributeFilter: ["disabled"] });
  document.addEventListener("pointerdown", stop, true);
  document.addEventListener("keydown", stop, true);
  document.addEventListener("focusin", stop, true);
}

export type Fut7DialogBaseProps = {
  open: boolean;
  title: string;
  description?: ReactNode;
  eyebrow?: string;
  tone?: Fut7DialogTone;
  size?: "md" | "lg" | "xl";
  icon?: ReactNode;
  help?: DialogHelp;
  helpKey?: string;
  children?: ReactNode;
  bodyClassName?: string;
  footer?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement>;
  onClose: () => void;
  onCloseButton?: () => void;
};

const toneStyles: Record<
  Fut7DialogTone,
  {
    ring: string;
    glow: string;
    iconWrap: string;
    icon: ReactNode;
    eyebrow: string;
  }
> = {
  default: {
    ring: "border-yellow-400/35",
    glow: "from-yellow-400/24 via-amber-500/10 to-transparent",
    iconWrap: "border-yellow-300/45 bg-yellow-400/12 text-yellow-200",
    icon: <Info size={24} />,
    eyebrow: "text-yellow-200/85",
  },
  warning: {
    ring: "border-amber-400/35",
    glow: "from-amber-400/25 via-yellow-500/10 to-transparent",
    iconWrap: "border-amber-300/45 bg-amber-400/12 text-amber-200",
    icon: <AlertTriangle size={24} />,
    eyebrow: "text-amber-200/85",
  },
  destructive: {
    ring: "border-red-400/35",
    glow: "from-red-500/22 via-amber-500/8 to-transparent",
    iconWrap: "border-red-300/45 bg-red-500/12 text-red-200",
    icon: <ShieldAlert size={24} />,
    eyebrow: "text-red-200/85",
  },
  success: {
    ring: "border-emerald-400/35",
    glow: "from-emerald-400/20 via-yellow-500/10 to-transparent",
    iconWrap: "border-emerald-300/45 bg-emerald-500/12 text-emerald-200",
    icon: <CheckCircle2 size={24} />,
    eyebrow: "text-emerald-200/85",
  },
};

export default function Fut7DialogBase({
  open,
  title,
  description,
  eyebrow,
  tone = "default",
  size = "md",
  icon,
  help,
  helpKey = "default",
  children,
  bodyClassName = "",
  footer,
  initialFocusRef,
  onClose,
  onCloseButton,
}: Fut7DialogBaseProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const helpId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const helpTitleRef = useRef<HTMLHeadingElement>(null);
  const focusHelp = useRef(false);
  const helpIdentity = useRef({ key: `${open}:${helpKey}`, epoch: 0 });
  if (helpIdentity.current.key !== `${open}:${helpKey}`)
    helpIdentity.current = { key: `${open}:${helpKey}`, epoch: helpIdentity.current.epoch + 1 };
  const epoch = helpIdentity.current.epoch;
  const [helpState, setHelpState] = useState({ epoch, open: false });
  const helpOpen = Boolean(help && open && helpState.epoch === epoch && helpState.open);
  const toggleHelp = () => {
    setHelpState({ epoch, open: !helpOpen });
    if (!helpOpen) {
      focusHelp.current = true;
      const body = scrollRef.current;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (body?.scrollTo) body.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      else if (body) body.scrollTop = 0;
    }
  };
  useEffect(() => {
    if (helpOpen && focusHelp.current) {
      focusHelp.current = false;
      helpTitleRef.current?.focus({ preventScroll: true });
    }
  }, [helpOpen]);
  const previousOverflow = useRef<string | null>(null);
  const styles = toneStyles[tone];

  useEffect(() => {
    if (!open) return;

    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const timer = window.setTimeout(() => {
      const preferred = initialFocusRef?.current;
      if (preferred?.isConnected && !preferred.matches(":disabled")) {
        preferred.focus();
      } else {
        closeButtonRef.current?.focus();
      }
    }, 0);
    return () => {
      window.clearTimeout(timer);
      restoreOpenerFocus(opener);
    };
  }, [open, initialFocusRef]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      } else if (event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((element) => element.getClientRects().length > 0);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;

    previousOverflow.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow.current ?? "";
    };
  }, [open]);

  if (!open) return null;

  const content = (
    <>
      {description ? <div className="text-zinc-300">{description}</div> : null}
      {children}
    </>
  );
  return (
    <HelpContext.Provider value={help ? { id: helpId, open: helpOpen, toggle: toggleHelp } : null}>
      <div className="fixed inset-0 z-[110] flex items-end justify-center px-0 pt-4 sm:items-center sm:px-4 sm:py-6">
        <div
          className="absolute inset-0 cursor-default bg-black/78 backdrop-blur-[3px]"
          aria-hidden="true"
          onClick={onClose}
        />

        <section
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className={`relative flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-t-[24px] border ${styles.ring} bg-[#111214] text-white shadow-[0_30px_110px_rgba(0,0,0,0.72)] sm:max-h-[calc(100dvh-3rem)] sm:rounded-[28px] ${size === "xl" ? "sm:max-w-3xl" : size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
        >
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b ${styles.glow}`}
          />
          <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-yellow-200/60 to-transparent" />

          <header className="relative flex shrink-0 items-start gap-3 border-b border-white/10 px-4 py-4 sm:gap-4 sm:px-7 sm:py-6">
            {help ? (
              <button
                type="button"
                aria-label={`Ajuda: ${help.title}`}
                aria-controls={helpId}
                aria-expanded={helpOpen}
                onClick={toggleHelp}
                className={`${helpStyles.trigger} flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${styles.iconWrap} sm:h-12 sm:w-12 sm:rounded-2xl`}
              >
                <Info size={24} aria-hidden="true" />
              </button>
            ) : (
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${styles.iconWrap} shadow-[0_0_30px_rgba(250,204,21,0.12)] sm:h-12 sm:w-12 sm:rounded-2xl`}
              >
                {icon ?? styles.icon}
              </div>
            )}
            <div className="min-w-0 flex-1 pr-1">
              {eyebrow ? (
                <p
                  className={`text-[11px] font-bold uppercase tracking-[0.22em] ${styles.eyebrow}`}
                >
                  {eyebrow}
                </p>
              ) : null}
              <h2 id={titleId} className="mt-1 text-lg font-bold leading-snug sm:text-xl">
                {title}
              </h2>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onCloseButton ?? onClose}
              className="shrink-0 rounded-xl border border-white/15 bg-white/5 p-2.5 text-zinc-200 transition hover:border-yellow-300/50 hover:text-yellow-200 focus:outline-none focus:ring-2 focus:ring-yellow-300"
              aria-label="Fechar modal"
            >
              <X size={18} />
            </button>
          </header>

          {(description || children || help) && (
            <div
              ref={scrollRef}
              data-dialog-scroll
              className={`relative min-h-0 flex-1 ${help ? "" : "space-y-5"} overflow-y-auto overscroll-contain px-4 py-5 text-sm leading-6 sm:px-7 sm:py-6 ${bodyClassName}`}
            >
              {help ? (
                <>
                  <section
                    id={helpId}
                    role="region"
                    aria-labelledby={`${helpId}-title`}
                    aria-hidden={!helpOpen}
                    className={helpStyles.reveal}
                    data-open={helpOpen}
                  >
                    <div className={helpStyles.clip}>
                      <div className={helpStyles.panel}>
                        <h3 id={`${helpId}-title`} ref={helpTitleRef} tabIndex={-1}>
                          {help.title}
                        </h3>
                        {help.content}
                      </div>
                    </div>
                  </section>
                  <div className="space-y-5">{content}</div>
                </>
              ) : (
                content
              )}
            </div>
          )}

          {footer ? (
            <footer className="relative grid shrink-0 grid-cols-2 gap-3 border-t border-white/10 bg-[#111214] px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] [&>button]:min-w-0 [&>button:only-child]:col-span-2 sm:flex sm:justify-end sm:px-7 sm:py-5">
              {footer}
            </footer>
          ) : null}
        </section>
      </div>
    </HelpContext.Provider>
  );
}
