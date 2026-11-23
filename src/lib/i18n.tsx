"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Locale = "es" | "en";
export const LOCALE_STORAGE_KEY = "path.locale";

const MESSAGES = {
  es: {
    // AppSwitcher & Settings
    "app.switch": "Cambiar de sub-app",
    "app.subapps": "Sub-apps",
    "app.settings": "Ajustes",
    "settings.title": "Ajustes de Path",
    "settings.language": "Idioma",
    "settings.theme": "Tema",
    "settings.theme.system": "Sistema",
    "settings.theme.light": "Claro",
    "settings.theme.dark": "Oscuro",
    "settings.close": "Cerrar",
    // ThemeToggle
    "theme.cycle.system": "Tema: Sistema (clic para cambiar a Claro)",
    "theme.cycle.light": "Tema: Claro (clic para cambiar a Oscuro)",
    "theme.cycle.dark": "Tema: Oscuro (clic para cambiar a Sistema)",
    // CommandPalette
    "cmd.placeholder": "Buscar documentos, hazes, cards o acciones…",
    "cmd.empty": "Sin resultados",
    "cmd.group.actions": "Acciones",
    "cmd.group.subapps": "Sub-apps",
    "cmd.group.docs": "Documentos (Ground)",
    "cmd.group.hazes": "Ideas (Haze)",
    "cmd.group.cards": "Tareas (Summit)",
    "cmd.action.newHaze": "Nuevo haze",
    "cmd.action.newDoc": "Ir a Ground",
    "cmd.action.theme": "Cambiar tema",
    "cmd.action.settings": "Abrir Ajustes",
    "cmd.untitled": "Sin título",
    // Haze
    "haze.overview": "Overview",
    "haze.save": "Guardar",
    "haze.addToGround": "Enviar a Ground",
    "haze.ground": "Ground",
    "haze.saving": "Guardando…",
    "haze.saved": "Guardado",
    "haze.error": "Error",
    "haze.delete": "Borrar haze",
    "haze.deleteConfirmTitle": "Borrar haze",
    "haze.deleteConfirmBody": "Este haze se eliminará de forma definitiva.",
    "haze.confirm": "Borrar",
    "haze.cancel": "Cancelar",
    "haze.empty": "Sin hazes (o filtros sin resultados).",
    // Ground
    "ground.projects": "Proyectos",
    "ground.newProject": "Nuevo proyecto",
    "ground.newDoc": "Nuevo documento",
    "ground.titlePlaceholder": "Título",
    "ground.emptyDoc": "Selecciona un documento o crea uno.",
    "ground.tasks": "Tareas",
    "ground.createTask": "Crear tarea",
    "ground.insertTask": "Insertar tarea",
    "ground.noTasks": "Este documento todavía no tiene tareas.",
    "ground.loadingTasks": "Cargando tareas…",
    "ground.inText": "en el texto",
    "ground.archived": "archivada",
    "ground.completed": "completada",
    // Summit
    "summit.newCardPlaceholder": "Título de la card…",
    "summit.addCard": "Card",
    "summit.searchPlaceholder": "Buscar en título y descripción",
    "summit.tags": "Tags",
    "summit.views": "Vistas",
    "summit.savedViews": "Vistas guardadas",
    "summit.noSavedViews": "No hay vistas guardadas",
    "summit.viewNamePlaceholder": "Nombre de la vista",
    "summit.saveView": "Guardar vista",
    "summit.deleteView": "Borrar",
    "summit.order.manual": "Manual",
    "summit.order.dueDate": "Fecha límite",
    "summit.order.priority": "Prioridad",
    "summit.expandPanel": "Expandir panel",
    "summit.collapsePanel": "Contraer panel",
    "summit.sourceDoc": "Documento de origen",
    "summit.noSourceDoc": "Sin documento de origen",
    "summit.changeSourceDoc": "Cambiar",
    "summit.unlinkSourceDoc": "Desvincular",
    // Haze — Capture, Overview
    "haze.overlay": "Overview",
    "haze.new": "Nuevo haze",
    "haze.fullscreen": "Pantalla completa",
    "haze.exitFullscreen": "Salir de pantalla completa",
    "haze.selected": "seleccionado(s)",
    "haze.clearSelection": "clear selection",
    "haze.merge": "Merge",
    "haze.merging": "Merging…",
    "haze.grounding": "Grounding…",
    "haze.tags": "tags",
    "haze.filterText": "Filtro de texto",
    "haze.filterTags": "Filtro de tags",
    "haze.filterTagSearch": "Filtrar tags…",
    "haze.filterDateFrom": "Fecha desde",
    "haze.filterDateTo": "Fecha hasta",
    "haze.last24h": "Últimas 24 h",
    "haze.last7d": "Últimos 7 días",
    "haze.tagsCount": "tags (N)",
    "haze.errorLoadTags": "No se pudieron cargar los tags",
    "haze.errorGround": "No se pudieron enviar los hazes a Ground",
    // Ground — DocTree
    "ground.dropRoot": "Soltar en raíz",
    "ground.collapse": "Colapsar",
    "ground.expand": "Expandir",
    "ground.newSubdoc": "Crear sub-doc",
    "ground.delete": "Eliminar",
    // Summit — Board, CardPanel, ColumnMenu
    "summit.newColumn": "Nueva columna",
    "summit.columnName": "Nombre de la columna",
    "summit.actionsSelection": "Acciones de la selección",
    "summit.destColumn": "Columna destino",
    "summit.cardNotFound": "Card no encontrada",
    "summit.cardDetail": "Detalle de la card",
    "summit.cardTitle": "Título de la card",
    "summit.cardUntitled": "Sin título",
    "summit.closeDetail": "Cerrar detalle",
    "summit.dueDate": "Fecha límite",
    "summit.priority": "Prioridad",
    "summit.saving": "guardando…",
    "summit.saved": "guardado",
    "summit.priority.low": "Baja",
    "summit.priority.medium": "Media",
    "summit.priority.high": "Alta",
  },
  en: {
    // AppSwitcher & Settings
    "app.switch": "Switch sub-app",
    "app.subapps": "Sub-apps",
    "app.settings": "Settings",
    "settings.title": "Path Settings",
    "settings.language": "Language",
    "settings.theme": "Theme",
    "settings.theme.system": "System",
    "settings.theme.light": "Light",
    "settings.theme.dark": "Dark",
    "settings.close": "Close",
    // ThemeToggle
    "theme.cycle.system": "Theme: System (click for Light)",
    "theme.cycle.light": "Theme: Light (click for Dark)",
    "theme.cycle.dark": "Theme: Dark (click for System)",
    // CommandPalette
    "cmd.placeholder": "Search docs, hazes, cards, or actions…",
    "cmd.empty": "No results",
    "cmd.group.actions": "Actions",
    "cmd.group.subapps": "Sub-apps",
    "cmd.group.docs": "Documents (Ground)",
    "cmd.group.hazes": "Ideas (Haze)",
    "cmd.group.cards": "Tasks (Summit)",
    "cmd.action.newHaze": "New haze",
    "cmd.action.newDoc": "Go to Ground",
    "cmd.action.theme": "Switch theme",
    "cmd.action.settings": "Open Settings",
    "cmd.untitled": "Untitled",
    // Haze
    "haze.overview": "Overview",
    "haze.save": "Save",
    "haze.addToGround": "Add to Ground",
    "haze.ground": "Ground",
    "haze.saving": "Saving…",
    "haze.saved": "Saved",
    "haze.error": "Error",
    "haze.delete": "Delete haze",
    "haze.deleteConfirmTitle": "Delete haze",
    "haze.deleteConfirmBody": "This haze will be permanently deleted.",
    "haze.confirm": "Delete",
    "haze.cancel": "Cancel",
    "haze.empty": "No hazes (or no matching filters).",
    // Ground
    "ground.projects": "Projects",
    "ground.newProject": "New project",
    "ground.newDoc": "New document",
    "ground.titlePlaceholder": "Title",
    "ground.emptyDoc": "Select a document or create one.",
    "ground.tasks": "Tasks",
    "ground.createTask": "Create task",
    "ground.insertTask": "Insert task",
    "ground.noTasks": "This document has no tasks yet.",
    "ground.loadingTasks": "Loading tasks…",
    "ground.inText": "in text",
    "ground.archived": "archived",
    "ground.completed": "done",
    // Summit
    "summit.newCardPlaceholder": "Card title…",
    "summit.addCard": "Card",
    "summit.searchPlaceholder": "Search title and description",
    "summit.tags": "Tags",
    "summit.views": "Views",
    "summit.savedViews": "Saved views",
    "summit.noSavedViews": "No saved views",
    "summit.viewNamePlaceholder": "View name",
    "summit.saveView": "Save view",
    "summit.deleteView": "Delete",
    "summit.order.manual": "Manual",
    "summit.order.dueDate": "Due date",
    "summit.order.priority": "Priority",
    "summit.expandPanel": "Expand panel",
    "summit.collapsePanel": "Collapse panel",
    "summit.sourceDoc": "Source document",
    "summit.noSourceDoc": "No source document",
    "summit.changeSourceDoc": "Change",
    "summit.unlinkSourceDoc": "Unlink",
    // Haze — Capture, Overview
    "haze.overlay": "Overview",
    "haze.new": "New haze",
    "haze.fullscreen": "Fullscreen",
    "haze.exitFullscreen": "Exit fullscreen",
    "haze.selected": "selected",
    "haze.clearSelection": "Clear selection",
    "haze.merge": "Merge",
    "haze.merging": "Merging…",
    "haze.grounding": "Grounding…",
    "haze.tags": "tags",
    "haze.filterText": "Text filter",
    "haze.filterTags": "Tags filter",
    "haze.filterTagSearch": "Filter tags…",
    "haze.filterDateFrom": "Date from",
    "haze.filterDateTo": "Date to",
    "haze.last24h": "Last 24h",
    "haze.last7d": "Last 7 days",
    "haze.tagsCount": "tags (N)",
    "haze.errorLoadTags": "Could not load tags",
    "haze.errorGround": "Could not send hazes to Ground",
    // Ground — DocTree
    "ground.dropRoot": "Drop in root",
    "ground.collapse": "Collapse",
    "ground.expand": "Expand",
    "ground.newSubdoc": "Create sub-document",
    "ground.delete": "Delete",
    // Summit — Board, CardPanel, ColumnMenu
    "summit.newColumn": "New column",
    "summit.columnName": "Column name",
    "summit.actionsSelection": "Selection actions",
    "summit.destColumn": "Destination column",
    "summit.cardNotFound": "Card not found",
    "summit.cardDetail": "Card detail",
    "summit.cardTitle": "Card title",
    "summit.cardUntitled": "Untitled",
    "summit.closeDetail": "Close detail",
    "summit.dueDate": "Due date",
    "summit.priority": "Priority",
    "summit.saving": "saving…",
    "summit.saved": "saved",
    "summit.priority.low": "Low",
    "summit.priority.medium": "Medium",
    "summit.priority.high": "High",
  },
} as const;

export type MessageKey = keyof typeof MESSAGES.es;

type I18nContextValue = {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: MessageKey) => string;
};

const I18nContext = createContext<I18nContextValue>({
  locale: "es",
  setLocale: () => {},
  t: (key) => MESSAGES.es[key],
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("es");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (saved === "es" || saved === "en") {
        setLocaleState(saved);
        document.documentElement.lang = saved;
      }
    } catch {
      /* noop */
    }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      /* noop */
    }
    document.documentElement.lang = next;
  }, []);

  const t = useCallback(
    (key: MessageKey) => MESSAGES[locale][key] ?? MESSAGES.es[key],
    [locale]
  );

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
