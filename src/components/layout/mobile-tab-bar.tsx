import { useTranslation } from "react-i18next";
import { LayoutGroup, motion } from "framer-motion";
import { Link, useRouterState } from "@tanstack/react-router";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/shared/lib/cn";
import { SPRING } from "@/shared/motion/tokens";
import { TOUR_TARGET_BY_ROUTE, useNavigationItems, type NavigationItem } from "@/shared/constants/navigation";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { useUiStore } from "@/store/ui-store";

// The app's daily loop — check the personalized feed, decide what to watch
// tonight, search for something new, or check tracked progress. Everything
// else (Series/Movies/People/Tracking/Stats/Activity/Settings) lives behind
// "More" instead, exactly like the sidebar already orders it.
const PRIMARY_TAB_PATHS = ["/", "/search", "/watch-tonight", "/library"];

function isItemActive(item: NavigationItem, pathname: string): boolean {
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

const TAB_PILL_ID = "tab-active-pill";

// One frame behind the active tab that slides to whichever tab becomes active.
function ActiveTabPill() {
  return (
    <motion.span
      layoutId={TAB_PILL_ID}
      transition={SPRING.snappy}
      aria-hidden="true"
      className="absolute inset-0 -z-10 rounded-2xl bg-primary/10"
    />
  );
}

function TabLink({ item, isActive }: { item: NavigationItem; isActive: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      aria-current={isActive ? "page" : undefined}
      data-tour={TOUR_TARGET_BY_ROUTE[item.to]}
      className={cn(
        "relative isolate flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[0.6875rem] font-medium transition-colors",
        isActive ? "text-primary" : "text-muted-foreground"
      )}
    >
      {isActive ? <ActiveTabPill /> : null}
      <Icon className="h-5 w-5" />
      <span>{item.label}</span>
    </Link>
  );
}

// The bottom-tab-bar counterpart to the desktop sidebar (see app-shell.tsx's
// lg: split) — fixed at the bottom, lg:hidden, so it never renders once the
// window is wide enough for the sidebar. "More" opens the exact same
// SidebarNav the desktop sidebar uses, in a bottom sheet, so nothing becomes
// unreachable — it's just deprioritized behind one extra tap.
export function MobileTabBar() {
  const { t } = useTranslation();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const navigationItems = useNavigationItems();
  const { moreSheetOpen, setMoreSheetOpen } = useUiStore();

  const primaryItems = PRIMARY_TAB_PATHS.map((path) => navigationItems.find((item) => item.to === path)).filter(
    (item): item is NavigationItem => Boolean(item)
  );
  const moreActive = !primaryItems.some((item) => isItemActive(item, pathname));

  return (
    <LayoutGroup id="mobile-tab-bar">
      <nav
        className="fixed inset-x-0 bottom-0 z-sticky flex items-stretch gap-1 border-t border-border bg-background/95 px-2 pb-[calc(0.5rem_+_env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden"
        aria-label={t("sidebar.brand.name")}
      >
        {primaryItems.map((item) => (
          <TabLink key={item.to} item={item} isActive={isItemActive(item, pathname)} />
        ))}

        <Sheet open={moreSheetOpen} onOpenChange={setMoreSheetOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-haspopup="true"
              aria-expanded={moreSheetOpen}
              className={cn(
                "relative isolate flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[0.6875rem] font-medium transition-colors",
                moreActive ? "text-primary" : "text-muted-foreground"
              )}
            >
              {moreActive ? <ActiveTabPill /> : null}
              <MoreHorizontal className="h-5 w-5" />
              <span>{t("common.more")}</span>
            </button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            size="xl"
            closeLabel={t("common.close")}
            // Radix's default auto-focus grabs the first focusable descendant
            // in DOM order — inside SidebarNav (shared with the desktop
            // <aside>) that's its "Collapse sidebar" button, which is
            // `hidden lg:flex` (desktop-only) here and so isn't actually a
            // sensible focus target for this mobile sheet. Preventing default
            // leaves focus on the dialog content itself instead (Radix's own
            // fallback), which is the more correct behavior either way.
            onOpenAutoFocus={(event) => event.preventDefault()}
          >
            <SheetTitle className="sr-only">{t("sidebar.brand.name")}</SheetTitle>
            <SheetDescription className="sr-only">{t("sidebar.brand.tagline")}</SheetDescription>
            <SidebarNav collapsed={false} onToggleCollapse={() => {}} onNavigate={() => setMoreSheetOpen(false)} />
          </SheetContent>
        </Sheet>
      </nav>
    </LayoutGroup>
  );
}
