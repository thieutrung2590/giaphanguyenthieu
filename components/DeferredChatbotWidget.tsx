"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const ChatbotWidget = dynamic(() => import("./ChatbotWidget"), {
  ssr: false,
});

export default function DeferredChatbotWidget() {
  const [shouldMount, setShouldMount] = useState(false);

  useEffect(() => {
    let idleId: number | undefined;
    let timerId: number | undefined;

    const mount = () => setShouldMount(true);

    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(mount, { timeout: 2000 });
    } else {
      timerId = window.setTimeout(mount, 1200);
    }

    return () => {
      if (idleId !== undefined && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, []);

  if (!shouldMount) return null;

  return <ChatbotWidget />;
}
