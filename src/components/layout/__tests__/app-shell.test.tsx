import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";
import type { PropsWithChildren } from "react";
import i18n from "@/i18n";
import { AppShell } from "../app-shell";

const routerState = { pathname: "/" };
const navigateSpy = vi.fn();
const historyBackSpy = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  Outlet: () => <div data-testid="outlet-content">outlet</div>,
  useRouter: () => ({
    navigate: navigateSpy,
    history: { back: historyBackSpy },
  }),
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => unknown }) =>
    select({ location: { pathname: routerState.pathname } }),
}));

const updatePreferenceSpy = vi.fn();
let preferencesData:
  { sidebarCollapsed?: boolean; onboardingCompleted?: boolean; tourCompleted?: boolean } | undefined = {
  sidebarCollapsed: false,
};

vi.mock("@/features/preferences/use-preferences", () => ({
  usePreferences: () => ({
    data: preferencesData,
    updatePreference: updatePreferenceSpy,
  }),
}));

vi.mock("@/components/desktop/command-palette", () => ({
  CommandPalette: () => <div data-testid="command-palette" />,
}));

const toastSpy = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/use-toast", () => ({ toast: toastSpy }));
vi.mock("@/components/layout/mobile-tab-bar", () => ({
  MobileTabBar: () => <div data-testid="mobile-tab-bar" />,
}));

vi.mock("@/components/layout/pull-to-refresh", () => ({
  PullToRefresh: ({ children }: PropsWithChildren) => <>{children}</>,
}));

vi.mock("@/components/layout/profile-switcher", () => ({
  ProfileSwitcher: () => <div data-testid="profile-switcher" />,
}));

vi.mock("@/components/layout/sidebar-nav", () => ({
  SidebarNav: ({ collapsed, onToggleCollapse }: { collapsed: boolean; onToggleCollapse: () => void }) => (
    <div data-testid="sidebar-nav" data-collapsed={collapsed}>
      <button type="button" onClick={onToggleCollapse}>
        toggle-collapse
      </button>
    </div>
  ),
}));

describe("AppShell", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    routerState.pathname = "/";
    preferencesData = { sidebarCollapsed: false };
    navigateSpy.mockClear();
    historyBackSpy.mockClear();
    updatePreferenceSpy.mockClear();
    Object.defineProperty(window, "history", {
      value: { length: 2, back: vi.fn() },
      writable: true,
      configurable: true,
    });
  });

  it("renders the Outlet inside the animated content area", () => {
    render(<AppShell />);

    expect(screen.getByTestId("outlet-content")).toBeInTheDocument();
  });

  it("does not render a back button on the root route", () => {
    routerState.pathname = "/";
    render(<AppShell />);

    expect(screen.queryByRole("button", { name: i18n.t("common.back") })).not.toBeInTheDocument();
    expect(screen.queryByText(i18n.t("common.back"))).not.toBeInTheDocument();
  });

  it("renders back buttons (mobile header + desktop) on a non-root route", () => {
    routerState.pathname = "/movies/42";
    render(<AppShell />);

    // Both the mobile header's icon-only Button (aria-label) and the
    // desktop button (visible text) resolve to the accessible name "Back".
    expect(screen.getAllByRole("button", { name: i18n.t("common.back") })).toHaveLength(2);
    // Desktop back button renders the label as visible text.
    expect(screen.getByText(i18n.t("common.back"))).toBeInTheDocument();
  });

  it("calls router.history.back() (not navigate) when window.history.length > 1", () => {
    routerState.pathname = "/movies/42";
    Object.defineProperty(window, "history", {
      value: { length: 3, back: vi.fn() },
      writable: true,
      configurable: true,
    });
    render(<AppShell />);

    screen.getAllByRole("button", { name: i18n.t("common.back") })[0]!.click();

    expect(historyBackSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  describe("handleGoBack fallback (window.history.length <= 1)", () => {
    beforeEach(() => {
      Object.defineProperty(window, "history", {
        value: { length: 1, back: vi.fn() },
        writable: true,
        configurable: true,
      });
    });

    it("falls back to the series detail route from a season path, capturing only the series segment", () => {
      routerState.pathname = "/series/42/season/3";
      render(<AppShell />);

      screen.getAllByRole("button", { name: i18n.t("common.back") })[0]!.click();

      expect(historyBackSpy).not.toHaveBeenCalled();
      expect(navigateSpy).toHaveBeenCalledWith({ to: "/series/42" });
    });

    it("falls back to the season route (not the series route) from an episode path", () => {
      routerState.pathname = "/series/42/season/3/episode/7";
      render(<AppShell />);

      screen.getAllByRole("button", { name: i18n.t("common.back") })[0]!.click();

      expect(historyBackSpy).not.toHaveBeenCalled();
      expect(navigateSpy).toHaveBeenCalledWith({ to: "/series/42/season/3" });
    });

    it("falls back to /series from a series detail path with no season segment", () => {
      routerState.pathname = "/series/42";
      render(<AppShell />);

      screen.getAllByRole("button", { name: i18n.t("common.back") })[0]!.click();

      expect(navigateSpy).toHaveBeenCalledWith({ to: "/series" });
    });

    it("falls back to /movies from a movie detail path", () => {
      routerState.pathname = "/movies/42";
      render(<AppShell />);

      screen.getAllByRole("button", { name: i18n.t("common.back") })[0]!.click();

      expect(navigateSpy).toHaveBeenCalledWith({ to: "/movies" });
    });

    it("falls back to /people from a person detail path", () => {
      routerState.pathname = "/people/42";
      render(<AppShell />);

      screen.getAllByRole("button", { name: i18n.t("common.back") })[0]!.click();

      expect(navigateSpy).toHaveBeenCalledWith({ to: "/people" });
    });

    it("does not render a back button on a non-detail path", () => {
      routerState.pathname = "/settings";
      render(<AppShell />);

      expect(screen.queryByRole("button", { name: i18n.t("common.back") })).not.toBeInTheDocument();
    });
  });

  describe("sidebar collapse", () => {
    it("uses the expanded grid-column class and marks SidebarNav as not collapsed by default", () => {
      preferencesData = { sidebarCollapsed: false };
      const { container } = render(<AppShell />);

      expect(container.querySelector(".lg\\:grid-cols-\\[17\\.5rem_minmax\\(0\\,1fr\\)\\]")).toBeInTheDocument();
      expect(container.querySelector(".lg\\:grid-cols-\\[5rem_minmax\\(0\\,1fr\\)\\]")).not.toBeInTheDocument();
      expect(screen.getByTestId("sidebar-nav")).toHaveAttribute("data-collapsed", "false");
    });

    it("uses the collapsed grid-column class when preferences.sidebarCollapsed is true", () => {
      preferencesData = { sidebarCollapsed: true };
      const { container } = render(<AppShell />);

      expect(container.querySelector(".lg\\:grid-cols-\\[5rem_minmax\\(0\\,1fr\\)\\]")).toBeInTheDocument();
      expect(container.querySelector(".lg\\:grid-cols-\\[17\\.5rem_minmax\\(0\\,1fr\\)\\]")).not.toBeInTheDocument();
      expect(screen.getByTestId("sidebar-nav")).toHaveAttribute("data-collapsed", "true");
    });

    it("calls updatePreference with the toggled value when SidebarNav's onToggleCollapse fires", () => {
      preferencesData = { sidebarCollapsed: false };
      render(<AppShell />);

      screen.getByRole("button", { name: "toggle-collapse" }).click();

      expect(updatePreferenceSpy).toHaveBeenCalledWith({ key: "sidebarCollapsed", value: true });
    });

    it("toggles back to false when currently collapsed", () => {
      preferencesData = { sidebarCollapsed: true };
      render(<AppShell />);

      screen.getByRole("button", { name: "toggle-collapse" }).click();

      expect(updatePreferenceSpy).toHaveBeenCalledWith({ key: "sidebarCollapsed", value: false });
    });
  });

  it("has no detectable accessibility violations on the root route", async () => {
    const { container } = render(<AppShell />);

    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no detectable accessibility violations on a detail route with back buttons", async () => {
    routerState.pathname = "/movies/42";
    const { container } = render(<AppShell />);

    expect(screen.getAllByRole("button", { name: i18n.t("common.back") })).toHaveLength(2);
    expect(await axe(container)).toHaveNoViolations();
  });

  describe("guided tour", () => {
    afterEach(() => {
      vi.restoreAllMocks();
      document.querySelectorAll("[data-tour]").forEach((element) => element.remove());
    });

    it("stays dismissed after Skip even when saving the 'tour completed' preference fails", async () => {
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
        top: 100,
        left: 100,
        bottom: 140,
        right: 200,
        width: 100,
        height: 40,
        x: 100,
        y: 100,
        toJSON: () => "",
      });
      const target = document.createElement("button");
      target.setAttribute("data-tour", "tour-library");
      document.body.appendChild(target);
      preferencesData = { sidebarCollapsed: false, onboardingCompleted: true, tourCompleted: false };
      updatePreferenceSpy.mockRejectedValue(new Error("sqlite is locked"));

      render(<AppShell />);
      expect(screen.getByRole("dialog", { name: i18n.t("onboarding.tour.library.title") })).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: i18n.t("onboarding.tour.skip") }));

      // The write failed, so the stored flag is still false — the tour must
      // not trap the user behind a dialog they already dismissed.
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("tells the user, and can be asked again, when a requested tour has nothing visible to point at", async () => {
      preferencesData = { sidebarCollapsed: false, onboardingCompleted: true, tourCompleted: true };
      render(<AppShell />);

      window.dispatchEvent(new Event("cinetrack:guided-tour"));
      await waitFor(() =>
        expect(toastSpy).toHaveBeenCalledWith({ description: i18n.t("onboarding.tour.unavailable") })
      );

      // Asking a second time works instead of being swallowed by a stuck flag.
      window.dispatchEvent(new Event("cinetrack:guided-tour"));
      await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(2));
    });

    it("stays quiet when the automatic tour has nothing visible yet", () => {
      preferencesData = { sidebarCollapsed: false, onboardingCompleted: true, tourCompleted: false };
      render(<AppShell />);

      expect(toastSpy).not.toHaveBeenCalled();
    });
  });
});
