import { MusicToggle } from "@/components/ChristmasMusic";
import { Logo } from "@/components/layout/Logo";
import { MainNav } from "@/components/layout/MainNav";
import { MobileNav } from "@/components/layout/MobileNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { PushToggle } from "@/features/push/components/PushToggle";
import { vapidKeys } from "@/features/push/lib/vapid";

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <MainNav />
        <div className="flex items-center gap-1">
          <MusicToggle />
          {vapidKeys && <PushToggle publicKey={vapidKeys.publicKey} />}
          <ThemeToggle />
          <MobileNav />
        </div>
      </div>
    </header>
  );
}
