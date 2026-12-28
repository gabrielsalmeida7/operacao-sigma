import { useCallback, useEffect, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface PwaStatus {
  isOnline: boolean;
  isStandalone: boolean;
  canInstall: boolean;
  isTauriApp: boolean;
  promptInstall: () => Promise<boolean>;
}

export function usePwaStatus(): PwaStatus {
  const isTauriApp = isTauri();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  useEffect(() => {
    if (isTauriApp || typeof window === "undefined") return;

    let active = true;
    const checkServer = async () => {
      if (!navigator.onLine) {
        if (active) setIsOnline(false);
        return;
      }
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        if (active) setIsOnline(res.ok);
      } catch {
        if (active) setIsOnline(false);
      }
    };

    checkServer();
    const timer = window.setInterval(checkServer, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isTauriApp]);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    isOnline: isTauriApp ? true : isOnline,
    isStandalone,
    canInstall: !isTauriApp && !isStandalone && deferredPrompt !== null,
    isTauriApp,
    promptInstall,
  };
}
