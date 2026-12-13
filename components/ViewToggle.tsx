"use client";

import { List, ListTree, Network } from "lucide-react";
import { useDashboardActions, useDashboardView } from "./DashboardContext";

export type ViewMode = "list" | "tree" | "mindmap";

export default function ViewToggle() {
  const { view: currentView } = useDashboardView();
  const { setView } = useDashboardActions();

  const tabs = [
    {
      id: "list",
      label: "Danh sách",
      icon: <List className="size-6 sm:size-4" />,
    },
    {
      id: "tree",
      label: "Sơ đồ cây",
      icon: <Network className="size-6 sm:size-4" />,
    },
    {
      id: "mindmap",
      label: "Mindmap",
      icon: <ListTree className="size-6 sm:size-4" />,
    },
  ] as const;

  return (
    <div className="flex bg-stone-200/50 p-1 rounded-full shadow-inner w-fit mx-auto mt-2 mb-1 relative border border-stone-200/60 backdrop-blur-sm z-10">
      {tabs.map((tab) => {
        const isActive = currentView === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => setView(tab.id as ViewMode)}
            className={`relative px-4 sm:px-5 py-1.5 sm:py-2 text-sm font-semibold rounded-full transition-all duration-200 ease-in-out z-10 flex items-center gap-2 border ${
              isActive
                ? "bg-white text-stone-900 shadow-sm border-stone-200/60"
                : "text-stone-500 hover:text-stone-800 border-transparent"
            }`}
          >
            <span
              className={`transition-colors duration-200 ${isActive ? "text-amber-700" : "text-stone-400"}`}
            >
              {tab.icon}
            </span>
            <span className="hidden sm:block tracking-wide">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
