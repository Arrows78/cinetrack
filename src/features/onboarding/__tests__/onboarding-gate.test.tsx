import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import i18n from "@/i18n";
import { OnboardingGate } from "../onboarding-gate";

const preferencesMock = vi.fn();
vi.mock("@/features/preferences/use-preferences", () => ({
  usePreferences: () => preferencesMock(),
}));

const libraryMediaKeysMock = vi.fn();
vi.mock("@/features/library/use-library", () => ({
  useLibraryStatusCounts: () => libraryMediaKeysMock(),
}));

const isTauriAppMock = vi.fn(() => true);
vi.mock("@/shared/lib/platform", () => ({ isTauriApp: () => isTauriAppMock() }));

vi.mock("@/features/onboarding/onboarding-screen", () => ({
  OnboardingScreen: () => <div data-testid="onboarding-screen" />,
}));

describe("OnboardingGate", () => {
  const updatePreferenceMock = vi.fn();
  const refetchPreferencesMock = vi.fn();
  const refetchLibraryKeysMock = vi.fn();

  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    isTauriAppMock.mockReset().mockReturnValue(true);
    updatePreferenceMock.mockReset().mockResolvedValue(undefined);
    refetchPreferencesMock.mockReset();
    refetchLibraryKeysMock.mockReset();
    preferencesMock.mockReset().mockReturnValue({
      data: { onboardingCompleted: false },
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchPreferencesMock,
      updatePreference: updatePreferenceMock,
      setPreference: updatePreferenceMock,
    });
    libraryMediaKeysMock.mockReset().mockReturnValue({
      data: { planned: 0, watching: 0, paused: 0, completed: 0, dropped: 0 },
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchLibraryKeysMock,
    });
  });

  it("renders the app straight away outside the Tauri window, whatever the reads are doing", () => {
    isTauriAppMock.mockReturnValue(false);
    preferencesMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: refetchPreferencesMock,
      updatePreference: updatePreferenceMock,
      setPreference: updatePreferenceMock,
    });
    render(
      <OnboardingGate>
        <div data-testid="app-child" />
      </OnboardingGate>
    );

    expect(screen.getByTestId("app-child")).toBeInTheDocument();
    expect(screen.queryByTestId("onboarding-screen")).not.toBeInTheDocument();
  });

  it("shows a loading screen while preferences are loading", () => {
    preferencesMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: refetchPreferencesMock,
      updatePreference: updatePreferenceMock,
      setPreference: updatePreferenceMock,
    });
    render(
      <OnboardingGate>
        <div data-testid="app" />
      </OnboardingGate>
    );
    expect(screen.getByText(i18n.t("onboarding.loading"))).toBeInTheDocument();
    expect(screen.queryByTestId("app")).not.toBeInTheDocument();
  });

  it("shows a loading screen while the library-keys check is loading", () => {
    libraryMediaKeysMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: refetchLibraryKeysMock,
    });
    render(
      <OnboardingGate>
        <div data-testid="app" />
      </OnboardingGate>
    );
    expect(screen.getByText(i18n.t("onboarding.loading"))).toBeInTheDocument();
  });

  it("renders children instead of blocking the whole app when preferences fail to load", () => {
    preferencesMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("boom"),
      refetch: refetchPreferencesMock,
      updatePreference: updatePreferenceMock,
      setPreference: updatePreferenceMock,
    });
    render(
      <OnboardingGate>
        <div data-testid="app" />
      </OnboardingGate>
    );
    expect(screen.getByTestId("app")).toBeInTheDocument();
    expect(screen.queryByTestId("onboarding-screen")).not.toBeInTheDocument();
  });

  it("renders children instead of blocking the whole app when the library-keys check fails", () => {
    libraryMediaKeysMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("boom"),
      refetch: refetchLibraryKeysMock,
    });
    render(
      <OnboardingGate>
        <div data-testid="app" />
      </OnboardingGate>
    );
    expect(screen.getByTestId("app")).toBeInTheDocument();
    expect(screen.queryByTestId("onboarding-screen")).not.toBeInTheDocument();
  });

  it("renders children once onboarding is already completed", () => {
    preferencesMock.mockReturnValue({
      data: { onboardingCompleted: true },
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchPreferencesMock,
      updatePreference: updatePreferenceMock,
      setPreference: updatePreferenceMock,
    });
    render(
      <OnboardingGate>
        <div data-testid="app" />
      </OnboardingGate>
    );
    expect(screen.getByTestId("app")).toBeInTheDocument();
    expect(screen.queryByTestId("onboarding-screen")).not.toBeInTheDocument();
  });

  it("renders the onboarding screen when not completed and the library is empty", () => {
    render(
      <OnboardingGate>
        <div data-testid="app" />
      </OnboardingGate>
    );
    expect(screen.getByTestId("onboarding-screen")).toBeInTheDocument();
    expect(screen.queryByTestId("app")).not.toBeInTheDocument();
  });

  it("renders children and silently marks onboarding complete for an existing install with a non-empty library", () => {
    libraryMediaKeysMock.mockReturnValue({
      data: { planned: 1, watching: 0, paused: 0, completed: 0, dropped: 0 },
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchLibraryKeysMock,
    });
    render(
      <OnboardingGate>
        <div data-testid="app" />
      </OnboardingGate>
    );
    expect(screen.getByTestId("app")).toBeInTheDocument();
    expect(screen.queryByTestId("onboarding-screen")).not.toBeInTheDocument();
    expect(updatePreferenceMock).toHaveBeenCalledWith({ key: "onboardingCompleted", value: true });
  });

  it("keeps the app displayed through a later background refetch, instead of flashing loading or onboarding again", () => {
    preferencesMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("boom"),
      refetch: refetchPreferencesMock,
      updatePreference: updatePreferenceMock,
      setPreference: updatePreferenceMock,
    });
    const { rerender } = render(
      <OnboardingGate>
        <div data-testid="app" />
      </OnboardingGate>
    );
    expect(screen.getByTestId("app")).toBeInTheDocument();

    // A query that's never succeeded goes back through TanStack Query's
    // "pending" status on every background refetch (e.g. one triggered by
    // children's own observers mounting) — neither loading nor error nor
    // success until it resolves again. The gate must not react to this.
    preferencesMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: refetchPreferencesMock,
      updatePreference: updatePreferenceMock,
      setPreference: updatePreferenceMock,
    });
    rerender(
      <OnboardingGate>
        <div data-testid="app" />
      </OnboardingGate>
    );

    expect(screen.getByTestId("app")).toBeInTheDocument();
    expect(screen.queryByText(i18n.t("onboarding.loading"))).not.toBeInTheDocument();
    expect(screen.queryByTestId("onboarding-screen")).not.toBeInTheDocument();
  });

  it("does not fire the silent mark-complete write once onboarding is already completed", () => {
    preferencesMock.mockReturnValue({
      data: { onboardingCompleted: true },
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchPreferencesMock,
      updatePreference: updatePreferenceMock,
      setPreference: updatePreferenceMock,
    });
    libraryMediaKeysMock.mockReturnValue({
      data: { planned: 1, watching: 0, paused: 0, completed: 0, dropped: 0 },
      isLoading: false,
      isError: false,
      error: null,
      refetch: refetchLibraryKeysMock,
    });
    render(
      <OnboardingGate>
        <div data-testid="app" />
      </OnboardingGate>
    );
    expect(updatePreferenceMock).not.toHaveBeenCalled();
  });
});
