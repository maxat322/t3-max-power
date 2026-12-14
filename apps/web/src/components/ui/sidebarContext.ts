import * as React from "react";

import type { ResponsiveSidebarState } from "./sidebarState";

export type SidebarContextProps = {
  state: ResponsiveSidebarState;
  open: boolean;
  setOpen: (open: boolean) => void;
  openMobile: boolean;
  mobileSheetMounted: boolean;
  setMobileSheetMounted: (mounted: boolean) => void;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
  /** Runs before the desktop sidebar collapses. */
  onCollapse: (listener: () => void) => () => void;
};

export type SidebarResolvedResizableOptions = {
  collapseOnResize: boolean;
  maxWidth: number;
  minWidth: number;
  onResize?: (width: number) => void;
  shouldAcceptWidth?: (context: {
    currentWidth: number;
    nextWidth: number;
    rail: HTMLButtonElement;
    side: "left" | "right";
    sidebarRoot: HTMLElement;
    wrapper: HTMLElement;
  }) => boolean;
  storageKey: string | null;
};

export type SidebarInstanceContextProps = {
  resizable: SidebarResolvedResizableOptions | null;
  side: "left" | "right";
};

export type SidebarMobileContextProps = Pick<SidebarContextProps, "isMobile" | "setOpenMobile">;

// Kept in a dependency-free module so Vite HMR invalidations of sidebar.tsx do not split
// SidebarContext between the mounted AppSidebarLayout and lazy-loaded routes.
export const SidebarContext = React.createContext<SidebarContextProps | null>(null);
// Unchanged by open and close, so the thread list does not re-render every row on each toggle.
export const SidebarMobileContext = React.createContext<SidebarMobileContextProps | null>(null);
export const SidebarInstanceContext = React.createContext<SidebarInstanceContextProps | null>(null);
