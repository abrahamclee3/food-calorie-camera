import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Camera, ChefHat, NotebookPen } from "lucide-react";
import { InstallPrompt } from "./install-prompt";
import { CatSticker } from "./cat-sticker";

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const tabs = [{ href: "/", label: "Today", Icon: Camera }, { href: "/cook", label: "Cook", Icon: ChefHat }, { href: "/log", label: "Journal", Icon: NotebookPen }];
  return (
    <div className="min-h-[100dvh] w-full">
      <header className="mx-auto flex max-w-xl items-center gap-3 px-5 pt-[max(env(safe-area-inset-top),1.25rem)] pb-2">
        <img src="/icon.png" alt="" className="h-9 w-9 rounded-xl plate-shadow" />
        <div className="leading-tight">
          <p className="font-serif text-lg font-semibold tracking-tight">Calorie Camera</p>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">a kitchen notebook</p>
        </div>
        <CatSticker variant="peeking" className="ml-auto h-12 w-12 translate-y-1 transition-transform duration-300" />
      </header>
      <main className="mx-auto max-w-xl px-5 pb-36">{children}</main>
      <InstallPrompt />
      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-center pb-[max(env(safe-area-inset-bottom),1rem)] pointer-events-none">
        <div className="pointer-events-auto flex gap-1 rounded-full border border-card-border bg-card/90 p-1.5 backdrop-blur plate-shadow">
          {tabs.map(({ href, label, Icon }) => {
            const active = loc === href;
            return (
              <Link key={href} href={href} data-testid={"link-nav-" + label.toLowerCase()}
                className={"flex items-center gap-2 rounded-full px-4 sm:px-5 py-2.5 text-sm font-medium transition-all duration-300 " + (active ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
                <Icon className="h-4 w-4" />{label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
