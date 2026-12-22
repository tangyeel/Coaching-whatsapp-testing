"use client";

import {
  Fragment,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * OriginMenu: anchored action menu that scales from the trigger centre.
 * Arrow keys move, Escape closes and returns focus to the trigger, click
 * outside closes. `items` is an array of
 * { label, onSelect, icon?, danger?, disabled?, hint?, separatorBefore? }.
 */
export default function OriginMenu({
  trigger,
  items = [],
  label = "Actions",
  align = "end",
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({
    top: 0,
    left: 0,
    originX: 0,
    originY: 0,
    ready: false,
  });
  const menuId = useId();
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const childRef = isValidElement(trigger) ? trigger.ref : null;

  const setTriggerRef = useCallback(
    (node) => {
      triggerRef.current = node;
      if (typeof childRef === "function") childRef(node);
      else if (childRef && typeof childRef === "object") childRef.current = node;
    },
    [childRef]
  );

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setPos((prev) => ({ ...prev, ready: false }));
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus?.({ preventScroll: true });
      });
    }
  }, []);

  const toggleMenu = useCallback(() => {
    if (open) {
      closeMenu(false);
      return;
    }
    setPos((prev) => ({ ...prev, ready: false }));
    setOpen(true);
  }, [open, closeMenu]);

  useIsomorphicLayoutEffect(() => {
    if (!open) return;
    const triggerNode = triggerRef.current;
    const menuNode = menuRef.current;
    if (!triggerNode || !menuNode) return;

    const triggerRect = triggerNode.getBoundingClientRect();
    const menuRect = menuNode.getBoundingClientRect();
    const gap = 8;
    const margin = 8;

    let left =
      align === "end" ? triggerRect.right - menuRect.width : triggerRect.left;
    left = Math.max(margin, Math.min(left, window.innerWidth - menuRect.width - margin));

    let top = triggerRect.bottom + gap;
    let placedAbove = false;
    if (
      top + menuRect.height > window.innerHeight - margin &&
      triggerRect.top - gap - menuRect.height >= margin
    ) {
      top = triggerRect.top - gap - menuRect.height;
      placedAbove = true;
    }
    top = Math.max(margin, Math.min(top, window.innerHeight - menuRect.height - margin));

    const triggerCenterX = triggerRect.left + triggerRect.width / 2;
    const triggerCenterY = triggerRect.top + triggerRect.height / 2;
    const originX = Math.max(0, Math.min(menuRect.width, triggerCenterX - left));
    const originY = placedAbove
      ? Math.max(0, Math.min(menuRect.height, triggerCenterY - top))
      : 0;

    setPos({ top, left, originX, originY, ready: true });
  }, [open, align]);

  useEffect(() => {
    if (!open || !pos.ready) return undefined;
    const firstItem = menuRef.current?.querySelector(
      '[role="menuitem"]:not([disabled])'
    );
    firstItem?.focus({ preventScroll: true });
    return undefined;
  }, [open, pos.ready]);

  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = (event) => {
      if (
        menuRef.current?.contains(event.target) ||
        triggerRef.current?.contains(event.target)
      ) {
        return;
      }
      closeMenu(false);
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    };

    const onViewportChange = (event) => {
      if (event?.type === "scroll" && menuRef.current?.contains(event.target)) {
        return;
      }
      closeMenu(false);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [open, closeMenu]);

  if (!isValidElement(trigger)) return null;

  const triggerNode = cloneElement(trigger, {
    ref: setTriggerRef,
    onClick: (event) => {
      trigger.props.onClick?.(event);
      toggleMenu();
    },
    onKeyDown: (event) => {
      trigger.props.onKeyDown?.(event);
      if (event.key === "ArrowDown" && !open) {
        event.preventDefault();
        toggleMenu();
      }
    },
    "aria-haspopup": "menu",
    "aria-expanded": open,
    "aria-controls": open ? menuId : undefined,
  });

  function handleMenuKeyDown(event) {
    const menuNode = menuRef.current;
    if (!menuNode) return;

    const enabled = Array.from(
      menuNode.querySelectorAll('[role="menuitem"]:not([disabled])')
    );
    if (enabled.length === 0) return;
    const current = enabled.indexOf(document.activeElement);
    let nextIndex = null;

    if (event.key === "ArrowDown") {
      nextIndex = current < 0 ? 0 : (current + 1) % enabled.length;
    } else if (event.key === "ArrowUp") {
      nextIndex = current <= 0 ? enabled.length - 1 : current - 1;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = enabled.length - 1;
    } else if (event.key === "Tab") {
      event.preventDefault();
      closeMenu(true);
      return;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      enabled[nextIndex].focus({ preventScroll: true });
    }
  }

  return (
    <>
      {triggerNode}
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label={label}
              onKeyDown={handleMenuKeyDown}
              className={`origin-menu fixed z-[150] max-h-[70vh] min-w-[12rem] max-w-[19rem] overflow-y-auto rounded-[10px] border border-light/15 bg-surface-1 p-1.5 shadow-modal ${className}`}
              data-ready={pos.ready ? "true" : "false"}
              style={{
                top: pos.top,
                left: pos.left,
                transformOrigin: `${pos.originX}px ${pos.originY}px`,
                visibility: pos.ready ? "visible" : "hidden",
              }}
            >
              {items.map((item, index) => {
                const Icon = item.icon;
                const itemButton = (
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    disabled={item.disabled}
                    onClick={() => {
                      const action = item.onSelect;
                      closeMenu(false);
                      action?.();
                    }}
                    className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-md px-3 text-left text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
                      item.danger
                        ? "text-danger hover:bg-danger/10"
                        : "text-light hover:bg-surface-2"
                    }`}
                  >
                    {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.hint ? (
                      <span className="tnum text-xs text-light-muted">{item.hint}</span>
                    ) : null}
                  </button>
                );

                if (item.separatorBefore) {
                  return (
                    <Fragment key={`item-${index}`}>
                      <div role="separator" className="my-1 h-px bg-light/10" />
                      {itemButton}
                    </Fragment>
                  );
                }

                return <Fragment key={`item-${index}`}>{itemButton}</Fragment>;
              })}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
