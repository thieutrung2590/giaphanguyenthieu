"use client";

import { useSearchParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ViewMode } from "./ViewToggle";

export type TreeDensity = "compact" | "standard" | "minimal";

export interface DashboardActions {
  setMemberModalId: (id: string | null) => void;
  setShowCreateMember: (show: boolean) => void;
  setShowAvatar: (show: boolean) => void;
  setView: (view: ViewMode) => void;
  setRootId: (id: string | null) => void;
  setBranch: (branch: number | null) => void;
  setTreeDensity: (d: TreeDensity) => void;
}

export interface DashboardModalState {
  memberModalId: string | null;
  showCreateMember: boolean;
}

export interface DashboardViewState {
  showAvatar: boolean;
  view: ViewMode;
  rootId: string | null;
  branch: number | null;
  treeDensity: TreeDensity;
}

export interface DashboardState
  extends DashboardActions,
    DashboardModalState,
    DashboardViewState {}

export const DashboardActionsContext = createContext<
  DashboardActions | undefined
>(undefined);
export const DashboardModalContext = createContext<
  DashboardModalState | undefined
>(undefined);
export const DashboardViewContext = createContext<
  DashboardViewState | undefined
>(undefined);

// Legacy unified context kept for backwards compatibility
export const DashboardContext = createContext<DashboardState | undefined>(
  undefined,
);

const NOOP_ACTIONS: DashboardActions = {
  setMemberModalId: () => {},
  setShowCreateMember: () => {},
  setShowAvatar: () => {},
  setView: () => {},
  setRootId: () => {},
  setBranch: () => {},
  setTreeDensity: () => {},
};

const DEFAULT_MODAL_STATE: DashboardModalState = {
  memberModalId: null,
  showCreateMember: false,
};

const DEFAULT_VIEW_STATE: DashboardViewState = {
  showAvatar: true,
  view: "list",
  rootId: null,
  branch: null,
  treeDensity: "compact",
};

const FALLBACK_DASHBOARD_STATE: DashboardState = {
  ...NOOP_ACTIONS,
  ...DEFAULT_MODAL_STATE,
  ...DEFAULT_VIEW_STATE,
};

export function DashboardProvider({
  children,
  initialView,
  initialRootId,
  initialBranch,
}: {
  children: React.ReactNode;
  initialView?: ViewMode;
  initialRootId?: string | null;
  initialBranch?: number | null;
}) {
  const searchParams = useSearchParams();
  const [memberModalId, setMemberModalId] = useState<string | null>(null);
  const [showCreateMember, setShowCreateMember] = useState(false);
  const [showAvatar, setShowAvatar] = useState<boolean>(true);
  const [view, setViewState] = useState<ViewMode>(initialView || "list");
  const [rootId, setRootIdState] = useState<string | null>(
    initialRootId || null,
  );
  const [branch, setBranchState] = useState<number | null>(
    initialBranch ?? null,
  );
  const [treeDensity, setTreeDensityState] = useState<TreeDensity>("compact");

  // Initialize from URL and listen to Next.js route changes
  useEffect(() => {
    const syncFromURL = () => {
      if (typeof window === "undefined") return;

      const sp = new URLSearchParams(window.location.search);

      const avatarParam = sp.get("avatar");
      setShowAvatar(avatarParam !== "hide");

      const viewParam = sp.get("view") as ViewMode;
      if (viewParam) setViewState(viewParam);

      const rootIdParam = sp.get("rootId");
      setRootIdState(rootIdParam);

      const modalId = sp.get("memberModalId");
      setMemberModalId(modalId);

      const branchParam = sp.get("branch");
      if (branchParam) {
        const num = parseInt(branchParam, 10);
        setBranchState(isNaN(num) ? null : num);
      } else {
        setBranchState(null);
      }

      const densityParam = sp.get("density");
      if (
        densityParam === "compact" ||
        densityParam === "standard" ||
        densityParam === "minimal"
      ) {
        setTreeDensityState(densityParam);
      } else {
        setTreeDensityState("compact");
      }
    };

    syncFromURL();
  }, [searchParams]);

  // Stable setters synced silently to URL
  const updateModalId = useCallback((id: string | null) => {
    setMemberModalId(id);
    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      if (id) {
        newUrl.searchParams.set("memberModalId", id);
      } else {
        newUrl.searchParams.delete("memberModalId");
      }
      window.history.replaceState(null, "", newUrl.toString());
    }
  }, []);

  const updateAvatar = useCallback((show: boolean) => {
    setShowAvatar(show);
    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      if (!show) {
        newUrl.searchParams.set("avatar", "hide");
      } else {
        newUrl.searchParams.delete("avatar");
      }
      window.history.replaceState(null, "", newUrl.toString());
    }
  }, []);

  const setView = useCallback((v: ViewMode) => {
    setViewState(v);
    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.set("view", v);
      window.history.replaceState(null, "", newUrl.toString());
    }
  }, []);

  const setRootId = useCallback((id: string | null) => {
    setRootIdState(id);
    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      if (id) {
        newUrl.searchParams.set("rootId", id);
      } else {
        newUrl.searchParams.delete("rootId");
      }
      window.history.replaceState(null, "", newUrl.toString());
    }
  }, []);

  const setBranch = useCallback((b: number | null) => {
    setBranchState(b);
    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      if (b !== null) {
        newUrl.searchParams.set("branch", b.toString());
      } else {
        newUrl.searchParams.delete("branch");
      }
      window.history.replaceState(null, "", newUrl.toString());
    }
  }, []);

  const setTreeDensity = useCallback((d: TreeDensity) => {
    setTreeDensityState(d);
    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      if (d === "compact") {
        newUrl.searchParams.delete("density");
      } else {
        newUrl.searchParams.set("density", d);
      }
      window.history.replaceState(null, "", newUrl.toString());
    }
  }, []);

  const actionsValue = useMemo<DashboardActions>(
    () => ({
      setMemberModalId: updateModalId,
      setShowCreateMember,
      setShowAvatar: updateAvatar,
      setView,
      setRootId,
      setBranch,
      setTreeDensity,
    }),
    [updateModalId, updateAvatar, setView, setRootId, setBranch, setTreeDensity],
  );

  const modalValue = useMemo<DashboardModalState>(
    () => ({
      memberModalId,
      showCreateMember,
    }),
    [memberModalId, showCreateMember],
  );

  const viewValue = useMemo<DashboardViewState>(
    () => ({
      showAvatar,
      view,
      rootId,
      branch,
      treeDensity,
    }),
    [showAvatar, view, rootId, branch, treeDensity],
  );

  const combinedValue = useMemo<DashboardState>(
    () => ({
      ...actionsValue,
      ...modalValue,
      ...viewValue,
    }),
    [actionsValue, modalValue, viewValue],
  );

  return (
    <DashboardActionsContext.Provider value={actionsValue}>
      <DashboardViewContext.Provider value={viewValue}>
        <DashboardModalContext.Provider value={modalValue}>
          <DashboardContext.Provider value={combinedValue}>
            {children}
          </DashboardContext.Provider>
        </DashboardModalContext.Provider>
      </DashboardViewContext.Provider>
    </DashboardActionsContext.Provider>
  );
}

export function useDashboardActions(): DashboardActions {
  const context = useContext(DashboardActionsContext);
  return context ?? NOOP_ACTIONS;
}

export function useDashboardModal(): DashboardModalState {
  const context = useContext(DashboardModalContext);
  return context ?? DEFAULT_MODAL_STATE;
}

export function useDashboardView(): DashboardViewState {
  const context = useContext(DashboardViewContext);
  return context ?? DEFAULT_VIEW_STATE;
}

export function useDashboard(): DashboardState {
  const context = useContext(DashboardContext);
  // Return a safe no-op fallback when used outside DashboardProvider
  // (e.g., on the /dashboard/members/[id] standalone page)
  return context ?? FALLBACK_DASHBOARD_STATE;
}
