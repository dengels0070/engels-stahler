import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { Button } from "./button";
export function Menu({
  label,
  action,
  children,
  options,
  className,
}: {
  label: string;
  action: string;
  children: ReactNode;
  options: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null),
    popup = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const box = popup.current!,
      button = trigger.current!,
      b = button.getBoundingClientRect(),
      below = b.top < innerHeight / 2;
    box.style.maxHeight = Math.max(0, (below ? innerHeight - b.bottom : b.top) - 18) + "px";
    box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, b.left)) + "px";
    box.style.transformOrigin = Math.min(box.offsetWidth, b.left + b.width / 2 - box.offsetLeft) + "px " + (below ? "top" : "bottom");
    box.style.top = (below ? b.bottom + 9 : b.top - box.offsetHeight - 9) + "px";
    for (const item of box.querySelectorAll("button")) item.setAttribute("role", "menuitem");
    (box.querySelector<HTMLButtonElement>("button.active") ?? box.querySelector("button"))?.focus();
    const events = new AbortController(),
      opts = { signal: events.signal };
    window.addEventListener("resize", () => setOpen(false), opts);
    document.addEventListener(
      "pointerdown",
      (e) => {
        if (!box.contains(e.target as Node) && !button.contains(e.target as Node)) setOpen(false);
      },
      opts,
    );
    return () => events.abort();
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return (
    <>
      <Button
        variant="glass"
        ref={trigger}
        data-action={action}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? "popup" : undefined}
        className={className}
        onClick={() => setOpen(!open)}
      >
        {children}
      </Button>
      {open &&
        createPortal(
          <div
            ref={popup}
            role="menu"
            tabIndex={-1}
            aria-label={label}
            id="popup"
            className="glass"
            onClick={(e) => {
              if ((e.target as Element).closest("button")) close();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" || e.key === "Tab") {
                e.stopPropagation();
                close();
                return;
              }
              if (!["Home", "End", "ArrowUp", "ArrowDown"].includes(e.key)) return;
              e.preventDefault();
              const buttons = Array.from(e.currentTarget.querySelectorAll("button"));
              const next = buttons.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowUp" ? -1 : 1);
              buttons[e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : (next + buttons.length) % buttons.length].focus();
            }}
          >
            {options}
          </div>,
          document.body,
        )}
    </>
  );
}
