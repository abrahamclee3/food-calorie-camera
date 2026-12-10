import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const DISMISS = "food-calorie-camera:install-dismissed";

export function InstallPrompt() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(DISMISS) === "1"; } catch { return false; } });

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    const ua = navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua) && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua)) setIos(true);
    const h = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  if (hidden || (!evt && !ios)) return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem(DISMISS, "1"); } catch { /* ignore */ } };

  return (
    <div className="fixed inset-x-0 bottom-24 z-30 flex justify-center px-5 rise">
      <div className="flex w-full max-w-xl items-center gap-3 rounded-2xl border border-card-border bg-card px-4 py-3 plate-shadow" data-testid="banner-install">
        <img src="/icon.png" alt="" className="h-9 w-9 rounded-lg" />
        <p className="flex-1 text-sm leading-snug">
          {evt ? "Keep the notebook on your home screen." : <>Tap <Share className="inline h-3.5 w-3.5 -mt-0.5" /> then "Add to Home Screen".</>}
        </p>
        {evt && (
          <button data-testid="button-install" onClick={async () => { await evt.prompt(); await evt.userChoice; setEvt(null); dismiss(); }}
            className="flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground active:scale-95 transition-transform">
            <Download className="h-3.5 w-3.5" />Install
          </button>
        )}
        <button data-testid="button-dismiss-install" onClick={dismiss} aria-label="Dismiss" className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
