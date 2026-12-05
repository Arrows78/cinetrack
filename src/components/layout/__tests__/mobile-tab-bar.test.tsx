import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren, ReactNode } from "react";
import i18n from "@/i18n";
import { useUiStore } from "@/store/ui-store";
import { MobileTabBar } from "../mobile-tab-bar";

const routerState = { pathname: "/" };

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    onClick,
    "data-tour": dataTour,
  }: PropsWithChildren<{ to: string; onClick?: () => void; "data-tour"?: string }>) => (
    <a href={to} onClick={onClick} data-tour={dataTour}>
      {children}
    </a>
  ),
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => unknown }) =>
    select({ location: { pathname: routerState.pathname } }),
}));

vi.mock("@/features/auth/use-auth", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAuth: () => ({
    configured: false,
    required: false,
    status: "ready",
    session: null,
    user: null,
    error: null,
    clearError: vi.fn(),
    signInWithProvider: vi.fn(),
    requestEmailOtp: vi.fn(),
    verifyEmailOtp: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock("@/features/profiles/use-profiles", () => ({
  useProfiles: () => ({ data: [], isLoading: false, isError: false }),
  useProfileSwitching: () => ({ switchingProfileId: null, switchToProfile: vi.fn() }),
}));

vi.mock("@/features/preferences/use-preferences", () => ({
  usePreferences: () => ({
    data: { theme: "dark", activeProfileId: "default" },
    updatePreference: vi.fn(),
  }),
}));

function renderTabBar(): ReturnType<typeof render> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<MobileTabBar />, { wrapper });
}

describe("MobileTabBar", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    useUiStore.setState({ moreSheetOpen: false });
  });

  it("renders the primary tabs plus a More trigger", () => {
    routerState.pathname = "/";
    renderTabBar();

    expect(screen.getByRole("link", { name: i18n.t("nav.home") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: i18n.t("nav.search") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: i18n.t("nav.watchTonight") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: i18n.t("nav.library") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: i18n.t("common.more") })).toBeInTheDocument();
  });

  it("tags the tabs the guided tour can point at, so the tour works on a phone", () => {
    routerState.pathname = "/";
    renderTabBar();

    expect(screen.getByRole("link", { name: i18n.t("nav.library") })).toHaveAttribute("data-tour", "tour-library");
    expect(screen.getByRole("link", { name: i18n.t("nav.watchTonight") })).toHaveAttribute(
      "data-tour",
      "tour-watch-tonight"
    );
    expect(screen.getByRole("link", { name: i18n.t("nav.home") })).not.toHaveAttribute("data-tour");
  });

  it("draws one active frame in the current tab, and in More when the page is not a primary one", () => {
    routerState.pathname = "/search";
    const { unmount } = renderTabBar();
    expect(document.querySelectorAll("a > span.bg-primary\\/10")).toHaveLength(1);
    expect(
      screen.getByRole("link", { name: i18n.t("nav.search") }).querySelector("span.bg-primary\\/10")
    ).not.toBeNull();
    unmount();

    routerState.pathname = "/settings";
    renderTabBar();
    expect(
      screen.getByRole("button", { name: i18n.t("common.more") }).querySelector("span.bg-primary\\/10")
    ).not.toBeNull();
  });

  it("opens the full navigation in a sheet from the More tab", () => {
    routerState.pathname = "/";
    renderTabBar();

    expect(screen.queryByRole("link", { name: i18n.t("nav.settings") })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: i18n.t("common.more") }));

    expect(screen.getByRole("link", { name: i18n.t("nav.settings") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: i18n.t("nav.series") })).toBeInTheDocument();
  });

  it("closes the sheet after picking a destination from it", () => {
    routerState.pathname = "/";
    renderTabBar();

    fireEvent.click(screen.getByRole("button", { name: i18n.t("common.more") }));
    expect(screen.getByRole("link", { name: i18n.t("nav.settings") })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: i18n.t("nav.series") }));

    expect(screen.queryByRole("link", { name: i18n.t("nav.settings") })).not.toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = renderTabBar();

    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no detectable accessibility violations with the More sheet open", async () => {
    renderTabBar();
    fireEvent.click(screen.getByRole("button", { name: i18n.t("common.more") }));

    expect(screen.getByRole("link", { name: i18n.t("nav.settings") })).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
