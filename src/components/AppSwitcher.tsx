"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * AppSwitcher — menú desplegable de navegación entre sub-apps.
 * Es el único mecanismo UI de navegación entre sub-apps (R3–R5, I2 de
 * `docs/product/spec/navigation.md`). El texto del botón no cambia entre
 * vistas dentro de una misma sub-app.
 */
type AppSwitcherProps = {
  current: { label: string; path: string };
};

const SUB_APPS: { label: string; path: string }[] = [
  { label: "Haze", path: "/haze" },
  { label: "Ground", path: "/ground" },
  { label: "Summit", path: "/summit" },
];

export default function AppSwitcher({ current }: AppSwitcherProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // R5: click fuera cierra el menú sin navegar.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const select = (app: { label: string; path: string }) => {
    setOpen(false);
    if (app.path === current.path) return; // R5: item actual → cierra sin navegar
    router.push(app.path);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        className="text-sm font-semibold text-neutral-800 hover:text-neutral-900 dark:text-neutral-200 dark:hover:text-white"
        aria-label="Cambiar de sub-app"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        {current.label}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Sub-apps"
          className="absolute left-0 top-full z-50 mt-1 w-32 rounded-md border border-neutral-200 bg-white py-1 shadow-md dark:border-neutral-700 dark:bg-neutral-900"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false); // R5: Esc cierra sin navegar
          }}
        >
          {SUB_APPS.map((app) => (
            <button
              key={app.path}
              role="menuitem"
              className={`block w-full px-3 py-1.5 text-left text-sm ${
                app.path === current.path
                  ? "font-semibold text-neutral-900 dark:text-white"
                  : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
              }`}
              onClick={() => select(app)}
            >
              {app.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
