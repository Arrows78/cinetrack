import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import i18n from "@/i18n";
import { SettingsPage } from "../settings-page";
import { chooseSelectValue, selectedValue } from "@/shared/test-utils";

// Same pattern as tracking-list.test.tsx: no RouterProvider exists in this
// render, so Link is stubbed down to a plain anchor.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: PropsWithChildren<{ to: string }>) => <a href={to}>{children}</a>,
}));

vi.mock("@/components/settings/backup-tools", () => ({ BackupTools: () => <div /> }));
vi.mock("@/components/settings/tvtime-import-card", () => ({ TvTimeImportCard: () => <div /> }));
vi.mock("@/components/settings/desktop-settings", () => ({ DesktopSettings: () => <div /> }));
vi.mock("@/components/settings/hidden-titles-card", () => ({ HiddenTitlesCard: () => <div /> }));

// Real SectionNav's useActiveSection needs a real IntersectionObserver
// (jsdom has none) — stubbed the same way home-page.test.tsx already does,
// since this suite's own assertions are about the settings form, not the
// jump nav's scroll-spy behavior.
vi.mock("@/components/ui/section-nav", () => ({ SectionNav: () => <div data-testid="section-nav" /> }));

let currentUser: { primaryEmailAddress: { emailAddress: string } } | null = null;
vi.mock("@/features/auth/use-auth", () => ({ useAuth: () => ({ user: currentUser, signOut: vi.fn() }) }));

// AccountSettingsCard has its own dedicated test file — always render it as
// signed-out here so this suite's assertions stay about the rest of the
// page, not Clerk's account-management flows.
vi.mock("@clerk/react", () => ({ useUser: () => ({ user: null }) }));

let authRequired = false;
vi.mock("@/features/auth", () => ({
  get authConfig() {
    return { required: authRequired };
  },
}));

const toastMock = vi.fn();
vi.mock("@/components/ui/use-toast", () => ({ toast: (...args: unknown[]) => toastMock(...args) }));

const requestPermissionMock = vi.fn();
vi.mock("@/features/desktop/notification-service", () => ({
  notificationService: {
    requestPermission: (...args: unknown[]) => requestPermissionMock(...args),
  },
}));

const listProfilesMock = vi.fn();
const createProfileMock = vi.fn();
const updateProfileMock = vi.fn();
const removeProfileMock = vi.fn();
const setProfilePinMock = vi.fn();
const clearProfilePinMock = vi.fn();
const verifyProfilePinMock = vi.fn();
vi.mock("@/features/profiles/profile-repository", () => ({
  profileRepository: {
    list: (...args: unknown[]) => listProfilesMock(...args),
    create: (...args: unknown[]) => createProfileMock(...args),
    update: (...args: unknown[]) => updateProfileMock(...args),
    remove: (...args: unknown[]) => removeProfileMock(...args),
    setPin: (...args: unknown[]) => setProfilePinMock(...args),
    clearPin: (...args: unknown[]) => clearProfilePinMock(...args),
    verifyPin: (...args: unknown[]) => verifyProfilePinMock(...args),
  },
}));

const setActiveProfileMock = vi.fn();
const getPreferencesMock = vi.fn();
const updatePreferenceMock = vi.fn();
const preferencesData = {
  theme: "dark" as const,
  accentColor: "violet" as const,
  language: "en" as const,
  region: "FR",
  defaultSearchType: "all" as const,
  reduceMotion: false,
  compactMode: false,
  sidebarCollapsed: false,
  libraryViewMode: "grid",
  spoilerProtection: true,
  notificationsEnabled: false,
  availabilityAlertsEnabled: false,
  desktopNotificationsEnabled: false,
  notifyHoursBefore: 24,
  availabilityCheckIntervalHours: 6,
  preferredProviderIds: [],
  activeProfileId: "default",
  userProfile: { id: "default", name: null },
};
vi.mock("@/features/preferences/preferences-repository", () => ({
  preferencesRepository: {
    getPreferences: (...args: unknown[]) => getPreferencesMock(...args),
    setActiveProfile: (...args: unknown[]) => setActiveProfileMock(...args),
    updatePreference: (...args: unknown[]) => updatePreferenceMock(...args),
  },
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<SettingsPage />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}

describe("SettingsPage — local profile management", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    authRequired = false;
    currentUser = null;
    listProfilesMock.mockReset().mockResolvedValue([
      { id: "default", name: "Default", avatar: null, createdAt: "2026-01-01", supabaseUserId: null },
      { id: "alex-id", name: "Alex", avatar: null, createdAt: "2026-01-02", supabaseUserId: null },
    ]);
    createProfileMock.mockReset();
    updateProfileMock.mockReset();
    removeProfileMock.mockReset().mockResolvedValue(undefined);
    setProfilePinMock.mockReset();
    clearProfilePinMock.mockReset();
    verifyProfilePinMock.mockReset();
    setActiveProfileMock.mockReset().mockResolvedValue(preferencesData);
    getPreferencesMock.mockReset().mockResolvedValue(preferencesData);
    updatePreferenceMock.mockReset().mockResolvedValue(preferencesData);
    toastMock.mockReset();
    requestPermissionMock.mockReset().mockResolvedValue(true);
  });

  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("offline mode: lists every local profile with the active one marked, and can switch", async () => {
    renderPage();

    expect(await screen.findByText("Default profile")).toBeInTheDocument();
    expect(screen.getByText("Alex")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();

    screen.getByText("Alex").click();

    await waitFor(() => expect(setActiveProfileMock).toHaveBeenCalledWith("alex-id", null, null));
  });

  it("offline mode: switching into a PIN-protected profile prompts for the PIN first, and unlocks on a correct one", async () => {
    listProfilesMock.mockReset().mockResolvedValue([
      { id: "default", name: "Default", avatar: null, createdAt: "2026-01-01", supabaseUserId: null },
      { id: "alex-id", name: "Alex", avatar: null, createdAt: "2026-01-02", supabaseUserId: null, hasPin: true },
    ]);
    verifyProfilePinMock.mockResolvedValueOnce(true);
    renderPage();

    await screen.findByText("Default profile");
    screen.getByText("Alex").click();

    expect(setActiveProfileMock).not.toHaveBeenCalled();
    const pinInput = await screen.findByLabelText("PIN");
    fireEvent.change(pinInput, { target: { value: "4242" } });
    screen.getByRole("button", { name: "Unlock" }).click();

    await waitFor(() => expect(verifyProfilePinMock).toHaveBeenCalledWith("alex-id", "4242"));
    // The verified PIN rides along: Rust refuses the switch without it.
    await waitFor(() => expect(setActiveProfileMock).toHaveBeenCalledWith("alex-id", null, "4242"));
  });

  it("offline mode: an incorrect PIN shows an inline error and never switches", async () => {
    listProfilesMock.mockReset().mockResolvedValue([
      { id: "default", name: "Default", avatar: null, createdAt: "2026-01-01", supabaseUserId: null },
      { id: "alex-id", name: "Alex", avatar: null, createdAt: "2026-01-02", supabaseUserId: null, hasPin: true },
    ]);
    verifyProfilePinMock.mockResolvedValueOnce(false);
    renderPage();

    await screen.findByText("Default profile");
    screen.getByText("Alex").click();

    const pinInput = await screen.findByLabelText("PIN");
    fireEvent.change(pinInput, { target: { value: "0000" } });
    screen.getByRole("button", { name: "Unlock" }).click();

    expect(await screen.findByText("Incorrect PIN. Please try again.")).toBeInTheDocument();
    expect(setActiveProfileMock).not.toHaveBeenCalled();
  });

  it("offline mode: creates a new unclaimed profile from the inline form", async () => {
    createProfileMock.mockResolvedValueOnce({
      id: "new-id",
      name: "Sam",
      avatar: null,
      createdAt: "2026-01-03",
      supabaseUserId: null,
    });
    renderPage();
    await screen.findByText("Default profile");

    const input = screen.getByLabelText("New profile name");
    fireEvent.change(input, { target: { value: "Sam" } });

    const createButton = screen.getByRole("button", { name: "Create profile" });
    await waitFor(() => expect(createButton).toBeEnabled());
    createButton.click();

    await waitFor(() => expect(createProfileMock).toHaveBeenCalledWith("Sam", null));
  });

  it("offline mode: renames a profile and sets its avatar from the inline edit form", async () => {
    updateProfileMock.mockResolvedValueOnce({
      id: "alex-id",
      name: "Alexandra",
      avatar: "cat",
      createdAt: "2026-01-02",
      supabaseUserId: null,
    });
    renderPage();
    await screen.findByText("Default profile");

    const editButton = screen.getByRole("button", { name: "Edit profile Alex" });
    editButton.click();

    const nameInput = await screen.findByLabelText("Profile name");
    fireEvent.change(nameInput, { target: { value: "Alexandra" } });
    const editForm = nameInput.parentElement as HTMLElement;
    fireEvent.click(within(editForm).getByRole("button", { name: "Cat" }));
    fireEvent.click(within(editForm).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(updateProfileMock).toHaveBeenCalledWith("alex-id", "Alexandra", "cat", null));
  });

  it("offline mode: sets a PIN on a profile from the inline edit form", async () => {
    setProfilePinMock.mockResolvedValueOnce({
      id: "alex-id",
      name: "Alex",
      avatar: null,
      createdAt: "2026-01-02",
      supabaseUserId: null,
      hasPin: true,
    });
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "Edit profile Alex" }).click();

    const pinInput = await screen.findByLabelText("PIN (4 to 6 digits)");
    fireEvent.change(pinInput, { target: { value: "1234" } });
    fireEvent.click(within(pinInput.parentElement as HTMLElement).getByRole("button", { name: "Set PIN" }));

    await waitFor(() => expect(setProfilePinMock).toHaveBeenCalledWith("alex-id", "1234", null));
  });

  it("offline mode: shows a loading spinner on the create-profile button while the mutation is pending", async () => {
    let resolveCreate!: (value: unknown) => void;
    createProfileMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveCreate = resolve;
      })
    );
    renderPage();
    await screen.findByText("Default profile");

    fireEvent.change(screen.getByLabelText("New profile name"), { target: { value: "Sam" } });
    const createButton = screen.getByRole("button", { name: "Create profile" });
    createButton.click();

    await waitFor(() => expect(createButton).toHaveAttribute("aria-busy", "true"));

    resolveCreate({ id: "new-id", name: "Sam", avatar: null, createdAt: "2026-01-03", supabaseUserId: null });
    await waitFor(() => expect(createButton).not.toHaveAttribute("aria-busy"));
  });

  it("offline mode: the default profile's delete button is disabled with an explanatory label, others aren't", async () => {
    renderPage();
    await screen.findByText("Default profile");

    const defaultDeleteButton = screen.getByRole("button", { name: "The default profile can't be deleted." });
    expect(defaultDeleteButton).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete profile Alex" })).toBeEnabled();
  });

  it("offline mode: deleting a profile goes through ConfirmDialog before calling remove", async () => {
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "Delete profile Alex" }).click();

    const dialogConfirm = await screen.findByRole("button", { name: "Delete" });
    expect(removeProfileMock).not.toHaveBeenCalled();
    dialogConfirm.click();

    await waitFor(() => expect(removeProfileMock).toHaveBeenCalledWith("alex-id", null));
  });

  it("auth-required mode: shows only the active profile, read-only, no switcher", async () => {
    authRequired = true;
    renderPage();

    expect(await screen.findByText("Default profile")).toBeInTheDocument();
    expect(screen.queryByText("Alex")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("New profile name")).not.toBeInTheDocument();
  });

  it("auth-required mode: shows the linked email for a non-default active profile", async () => {
    authRequired = true;
    currentUser = { primaryEmailAddress: { emailAddress: "alex@example.com" } };
    getPreferencesMock.mockReset().mockResolvedValue({ ...preferencesData, activeProfileId: "alex-id" });
    renderPage();

    expect(await screen.findByText("Alex")).toBeInTheDocument();
    expect(screen.getByText("Linked to alex@example.com")).toBeInTheDocument();
  });

  it("offline mode: canceling the delete confirmation never calls remove", async () => {
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "Delete profile Alex" }).click();
    const cancelButton = await screen.findByRole("button", { name: "Cancel" });
    cancelButton.click();

    await waitFor(() => expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument());
    expect(removeProfileMock).not.toHaveBeenCalled();
  });

  // The app-wide MutationCache.onError handler (see query-client.ts and its
  // own test) is now the single place this failure surfaces to the user —
  // this page no longer shows its own error toast, which would otherwise
  // double up with that global one.
  it("offline mode: does not show its own error toast when removing a profile fails", async () => {
    removeProfileMock.mockReset().mockRejectedValueOnce(new Error("boom"));
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "Delete profile Alex" }).click();
    (await screen.findByRole("button", { name: "Delete" })).click();

    await waitFor(() => expect(removeProfileMock).toHaveBeenCalled());
    expect(toastMock).not.toHaveBeenCalled();
  });

  it("offline mode: shows an error toast when switching profiles fails", async () => {
    setActiveProfileMock.mockReset().mockRejectedValueOnce(new Error("boom"));
    renderPage();
    await screen.findByText("Default profile");

    screen.getByText("Alex").click();

    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith({
        description: "Couldn't switch profiles. Please try again.",
        variant: "error",
      })
    );
  });

  it("offline mode: does not show its own error toast when creating a profile fails", async () => {
    createProfileMock.mockReset().mockRejectedValueOnce(new Error("boom"));
    renderPage();
    await screen.findByText("Default profile");

    const input = screen.getByLabelText("New profile name");
    fireEvent.change(input, { target: { value: "Sam" } });
    const createButton = screen.getByRole("button", { name: "Create profile" });
    await waitFor(() => expect(createButton).toBeEnabled());
    createButton.click();

    await waitFor(() => expect(createProfileMock).toHaveBeenCalled());
    expect(toastMock).not.toHaveBeenCalled();
  });

  it("offline mode: shows a remote-error state with retry when profiles fail to load", async () => {
    listProfilesMock.mockReset().mockRejectedValue(new Error("sqlite unavailable"));
    renderPage();

    const retryButton = await screen.findByRole("button", { name: "Try again" });
    expect(listProfilesMock).toHaveBeenCalledTimes(1);

    retryButton.click();
    await waitFor(() => expect(listProfilesMock).toHaveBeenCalledTimes(2));
  });
});

describe("SettingsPage — preferences", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    authRequired = false;
    listProfilesMock
      .mockReset()
      .mockResolvedValue([
        { id: "default", name: "Default", avatar: null, createdAt: "2026-01-01", supabaseUserId: null },
      ]);
    getPreferencesMock.mockReset().mockResolvedValue(preferencesData);
    updatePreferenceMock.mockReset().mockResolvedValue(preferencesData);
    toastMock.mockReset();
    requestPermissionMock.mockReset().mockResolvedValue(true);
  });

  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("shows a remote-error state when preferences fail to load", async () => {
    getPreferencesMock.mockReset().mockRejectedValue(new Error("sqlite unavailable"));
    renderPage();

    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("keeps the data, desktop and about sections reachable when preferences fail to load", async () => {
    getPreferencesMock.mockReset().mockRejectedValue(new Error("sqlite unavailable"));
    renderPage();

    await screen.findByRole("button", { name: "Try again" });
    // Backup, database check and diagnostics live there: the way out of the failure.
    expect(screen.getByRole("heading", { name: i18n.t("settings.sections.data") })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: i18n.t("settings.desktopSecurity") })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: i18n.t("settings.sections.about") })).toBeInTheDocument();
    // The sections built on preferences are not rendered over a failed read.
    expect(screen.queryByRole("heading", { name: i18n.t("settings.sections.notifications") })).not.toBeInTheDocument();
  });

  it("changes the accent color when a swatch is clicked", async () => {
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "Blue" }).click();

    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("accentColor", "blue"));
  });

  it("updates the language preference and the active i18n language", async () => {
    renderPage();
    await screen.findByText("Default profile");

    const languageSelect = screen.getByRole("combobox", { name: "Language" });
    chooseSelectValue(languageSelect, "fr");

    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("language", "fr"));
    await waitFor(() => expect(i18n.language).toBe("fr"));
  });

  it("updates the TMDB region preference", async () => {
    renderPage();
    await screen.findByText("Default profile");

    const regionSelect = screen.getByRole("combobox", { name: "TMDB region" });
    chooseSelectValue(regionSelect, "US");

    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("region", "US"));
  });

  it("updates the default search type from the filter bar", async () => {
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "Series" }).click();

    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("defaultSearchType", "series"));
  });

  it("toggles reduce-motion, compact mode and spoiler protection", async () => {
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "Reduce animations" }).click();
    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("reduceMotion", true));

    screen.getByRole("button", { name: "Compact mode" }).click();
    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("compactMode", true));

    screen.getByRole("button", { name: "Spoiler protection" }).click();
    await waitFor(() =>
      // preferencesData starts with spoilerProtection: true, so toggling flips it off.
      expect(updatePreferenceMock).toHaveBeenCalledWith("spoilerProtection", false)
    );
  });

  it("enables calendar notifications directly, without requesting OS permission", async () => {
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "Calendar notifications" }).click();

    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("notificationsEnabled", true));
    expect(requestPermissionMock).not.toHaveBeenCalled();
  });

  it("lets the viewer configure release reminders, including the release day itself", async () => {
    renderPage();
    const select = await screen.findByRole("combobox", { name: "Remind me before a release" });
    await waitFor(() => expect(selectedValue(select)).toBe(String("24")));
    chooseSelectValue(select, "0");
    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("notifyHoursBefore", 0));
    expect(requestPermissionMock).not.toHaveBeenCalled();
  });

  it("enables availability alerts directly, without requesting OS permission", async () => {
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "Availability alerts" }).click();

    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("availabilityAlertsEnabled", true));
    expect(requestPermissionMock).not.toHaveBeenCalled();
  });

  it("enables desktop notifications once permission is granted", async () => {
    requestPermissionMock.mockResolvedValue(true);
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "System notifications" }).click();

    await waitFor(() => expect(requestPermissionMock).toHaveBeenCalled());
    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("desktopNotificationsEnabled", true));
  });

  it("does not enable desktop notifications when permission is refused", async () => {
    requestPermissionMock.mockResolvedValue(false);
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "System notifications" }).click();

    await waitFor(() => expect(requestPermissionMock).toHaveBeenCalled());
    expect(updatePreferenceMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ key: "desktopNotificationsEnabled" })
    );
  });

  it("says why when the system refuses the notification permission", async () => {
    requestPermissionMock.mockResolvedValue(false);
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "System notifications" }).click();

    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith({
        description: i18n.t("settings.notificationsPermissionDenied"),
        variant: "error",
      })
    );
  });

  it("reports a failing permission request instead of leaving it unhandled", async () => {
    requestPermissionMock.mockRejectedValue(new Error("plugin unavailable"));
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "System notifications" }).click();

    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith({
        description: i18n.t("settings.notificationsToggleFailed"),
        variant: "error",
      })
    );
    expect(updatePreferenceMock).not.toHaveBeenCalledWith("desktopNotificationsEnabled", true);
  });

  it("adds a streaming platform to preferredProviderIds when its chip is toggled on", async () => {
    renderPage();
    await screen.findByText("Default profile");

    screen.getByRole("button", { name: "Netflix" }).click();

    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("preferredProviderIds", [8]));
  });

  it("removes an already-selected streaming platform when its chip is toggled off", async () => {
    getPreferencesMock.mockReset().mockResolvedValue({ ...preferencesData, preferredProviderIds: [8, 337] });
    renderPage();
    await screen.findByText("Default profile");

    const netflixChip = await screen.findByRole("button", { name: "Netflix" });
    expect(netflixChip).toHaveAttribute("aria-pressed", "true");
    netflixChip.click();

    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("preferredProviderIds", [337]));
  });

  it("updates the availability check frequency preference", async () => {
    renderPage();
    await screen.findByText("Default profile");

    const frequencySelect = screen.getByRole("combobox", { name: "Check frequency" });
    chooseSelectValue(frequencySelect, "12");

    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledWith("availabilityCheckIntervalHours", 12));
  });

  it("ignores a second click on a toggle while the first write is still pending", async () => {
    let finishWrite: (value: typeof preferencesData) => void = () => undefined;
    updatePreferenceMock.mockReset().mockImplementation(
      () =>
        new Promise<typeof preferencesData>((resolve) => {
          finishWrite = resolve;
        })
    );
    renderPage();
    await screen.findByText("Default profile");

    const toggle = screen.getByRole("button", { name: "Compact mode" });
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toBeDisabled());
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "Reduce animations" }));

    await waitFor(() => expect(updatePreferenceMock).toHaveBeenCalledTimes(1));
    expect(updatePreferenceMock).toHaveBeenCalledWith("compactMode", true);
    finishWrite({ ...preferencesData, compactMode: true });
    await waitFor(() => expect(screen.getByRole("button", { name: "Compact mode" })).toBeEnabled());
  });

  it("ignores a second change of a select while the first write is still pending", async () => {
    updatePreferenceMock.mockReset().mockImplementation(() => new Promise(() => undefined));
    renderPage();
    await screen.findByText("Default profile");

    const regionSelect = screen.getByRole("combobox", { name: "TMDB region" });
    chooseSelectValue(regionSelect, "US");
    await waitFor(() => expect(regionSelect).toBeDisabled());
    // While the write is pending the select cannot be opened, so a second choice cannot be made.
    fireEvent.click(regionSelect);

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(updatePreferenceMock).toHaveBeenCalledTimes(1);
  });

  it("links to the dedicated availability-alerts management page", async () => {
    renderPage();
    await screen.findByText("Default profile");

    expect(screen.getByRole("link", { name: "Manage alerts" })).toHaveAttribute("href", "/availability-alerts");
  });

  it("has no detectable accessibility violations once preferences have loaded", async () => {
    const { container } = renderPage();
    await screen.findByText("Default profile");

    expect(await axe(container)).toHaveNoViolations();
  });
});
