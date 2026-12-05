import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "@/i18n";
import type * as FormatModule from "@/shared/utils/format";
import { DesktopSettings } from "../desktop-settings";
import { chooseSelectValue, selectedValue } from "@/shared/test-utils";

const toastMock = vi.fn();
vi.mock("@/components/ui/use-toast", () => ({ toast: (...args: unknown[]) => toastMock(...args) }));

const loggerWarnMock = vi.fn();
const loggerErrorMock = vi.fn();
const readRecentMock = vi.fn();
const clearMock = vi.fn();
vi.mock("@/shared/lib/logger", () => ({
  logger: {
    info: vi.fn(),
    warn: (...args: unknown[]) => loggerWarnMock(...args),
    error: (...args: unknown[]) => loggerErrorMock(...args),
    readRecent: (...args: unknown[]) => readRecentMock(...args),
    clear: (...args: unknown[]) => clearMock(...args),
  },
}));

const updateGlobalShortcutMock = vi.fn<(next: string) => Promise<void>>();
vi.mock("@/features/desktop/use-desktop-shortcuts", () => ({
  useDesktopShortcuts: () => ({ updateGlobalShortcut: (next: string) => updateGlobalShortcutMock(next) }),
}));

const getLastBackupStatusMock = vi.fn();
const createAutomaticBackupMock = vi.fn();
const checkDataIntegrityMock = vi.fn();
const getAutomaticBackupInfoMock = vi.fn();
const restoreAutomaticBackupMock = vi.fn();
vi.mock("@/features/backup/maintenance-service", () => ({
  maintenanceService: {
    getLastBackupStatus: (...args: unknown[]) => getLastBackupStatusMock(...args),
    createAutomaticBackup: (...args: unknown[]) => createAutomaticBackupMock(...args),
    checkDataIntegrity: (...args: unknown[]) => checkDataIntegrityMock(...args),
    getAutomaticBackupInfo: (...args: unknown[]) => getAutomaticBackupInfoMock(...args),
    restoreAutomaticBackup: (...args: unknown[]) => restoreAutomaticBackupMock(...args),
  },
}));

const saveMock = vi.fn();
const unlockMock = vi.fn();
const lockMock = vi.fn();
vi.mock("@/features/desktop/token-vault", () => ({
  tokenVault: {
    save: (...args: unknown[]) => saveMock(...args),
    unlock: (...args: unknown[]) => unlockMock(...args),
    lock: (...args: unknown[]) => lockMock(...args),
  },
}));

const checkAndInstallMock = vi.fn();
vi.mock("@/features/desktop/update-service", () => ({
  updateService: { checkAndInstall: (...args: unknown[]) => checkAndInstallMock(...args) },
}));

const exportSummaryMock = vi.fn();
vi.mock("@/features/desktop/diagnostics-service", () => ({
  diagnosticsService: { exportSummary: (...args: unknown[]) => exportSummaryMock(...args) },
}));

const exportSupportReportMock = vi.fn();
vi.mock("@/features/desktop/support-report", () => ({
  buildSupportReport: vi.fn(),
  redactDiagnosticLine: (line: string) => line,
  exportSupportReport: (...args: unknown[]) => exportSupportReportMock(...args),
}));

const disableMock = vi.fn();
const enableMock = vi.fn();
const isEnabledMock = vi.fn();
vi.mock("@tauri-apps/plugin-autostart", () => ({
  disable: (...args: unknown[]) => disableMock(...args),
  enable: (...args: unknown[]) => enableMock(...args),
  isEnabled: (...args: unknown[]) => isEnabledMock(...args),
}));

const isTauriAppMock = vi.fn(() => true);
const isDesktopAppMock = vi.fn(() => true);
vi.mock("@/shared/lib/platform", () => ({
  isTauriApp: () => isTauriAppMock(),
  isDesktopApp: () => isDesktopAppMock(),
  isMacOs: () => false,
}));

let mockCommandPaletteShortcut: string | undefined = "mod+k";
let mockGlobalCommandPaletteShortcut: string | undefined = "mod+shift+k";
let mockBackupFrequency: "daily" | "weekly" | "off" | undefined = "daily";
const updatePreferenceMock = vi.fn();
vi.mock("@/features/preferences/use-preferences", () => ({
  usePreferences: () => ({
    data: {
      commandPaletteShortcut: mockCommandPaletteShortcut,
      globalCommandPaletteShortcut: mockGlobalCommandPaletteShortcut,
      backupFrequency: mockBackupFrequency,
    },
    updatePreference: (...args: unknown[]) => updatePreferenceMock(...args),
    setPreference: (...args: unknown[]) => updatePreferenceMock(...args),
    isSaving: false,
  }),
}));

const formatRelativeDateMock = vi.fn<(iso: string) => string>(() => "3 days ago");
vi.mock("@/shared/utils/format", async (importOriginal) => {
  const actual = await importOriginal<typeof FormatModule>();
  return { ...actual, formatRelativeDate: (iso: string) => formatRelativeDateMock(iso) };
});

describe("DesktopSettings", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    toastMock.mockReset();
    loggerWarnMock.mockReset();
    loggerErrorMock.mockReset();
    readRecentMock.mockReset().mockResolvedValue(null);
    clearMock.mockReset().mockResolvedValue(undefined);

    getLastBackupStatusMock.mockReset().mockResolvedValue(null);
    createAutomaticBackupMock.mockReset().mockResolvedValue(undefined);
    checkDataIntegrityMock.mockReset();
    getAutomaticBackupInfoMock.mockReset();
    restoreAutomaticBackupMock.mockReset().mockResolvedValue(undefined);

    saveMock.mockReset().mockResolvedValue(undefined);
    unlockMock.mockReset();
    lockMock.mockReset();

    checkAndInstallMock.mockReset();
    exportSummaryMock.mockReset().mockResolvedValue({ commands: [], totalLinesParsed: 0 });

    disableMock.mockReset().mockResolvedValue(undefined);
    enableMock.mockReset().mockResolvedValue(undefined);
    isEnabledMock.mockReset().mockResolvedValue(false);

    isTauriAppMock.mockReset().mockReturnValue(true);
    isDesktopAppMock.mockReset().mockReturnValue(true);
    formatRelativeDateMock.mockReset().mockReturnValue("3 days ago");
    updatePreferenceMock.mockReset().mockResolvedValue(undefined);
    mockCommandPaletteShortcut = "mod+k";
    mockGlobalCommandPaletteShortcut = "mod+shift+k";
    updateGlobalShortcutMock.mockReset().mockResolvedValue(undefined);

    // jsdom doesn't implement the Clipboard API.
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      writable: true,
      configurable: true,
    });

    // jsdom throws "not implemented: navigation" on a real reload.
    vi.stubGlobal("location", { ...window.location, reload: vi.fn() });
  });

  describe("outside Tauri", () => {
    it("renders only the TMDB vault card and skips every backend call on mount", async () => {
      isTauriAppMock.mockReturnValue(false);
      isDesktopAppMock.mockReturnValue(false);
      render(<DesktopSettings />);

      expect(screen.getByText("TMDB vault")).toBeInTheDocument();
      expect(screen.queryByText("System integration")).not.toBeInTheDocument();
      expect(screen.queryByText("Automatic backup")).not.toBeInTheDocument();
      expect(screen.queryByText("Diagnostics (local log)")).not.toBeInTheDocument();
      expect(screen.queryByText("Restore the automatic backup?")).not.toBeInTheDocument();

      // Let any microtasks flush, then confirm nothing backend-related fired.
      await Promise.resolve();
      expect(isEnabledMock).not.toHaveBeenCalled();
      expect(getLastBackupStatusMock).not.toHaveBeenCalled();
      expect(readRecentMock).not.toHaveBeenCalled();
      expect(exportSummaryMock).not.toHaveBeenCalled();
    });
  });

  describe("inside Tauri: mount effects", () => {
    it("calls isEnabled, getLastBackupStatus, readRecent and exportSummary on mount", async () => {
      render(<DesktopSettings />);

      await waitFor(() => expect(isEnabledMock).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(getLastBackupStatusMock).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(readRecentMock).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(exportSummaryMock).toHaveBeenCalledTimes(1));

      expect(screen.getByText("System integration")).toBeInTheDocument();
      expect(screen.getByText("Automatic backup")).toBeInTheDocument();
      expect(screen.getByText("Diagnostics (local log)")).toBeInTheDocument();
      expect(screen.getByText("Command timing summary")).toBeInTheDocument();
    });

    it("logs a warning through logger.warn when each mount call rejects", async () => {
      isEnabledMock.mockRejectedValueOnce(new Error("autostart broke"));
      getLastBackupStatusMock.mockRejectedValueOnce(new Error("status broke"));
      readRecentMock.mockRejectedValueOnce(new Error("logs broke"));
      exportSummaryMock.mockRejectedValueOnce(new Error("summary broke"));

      render(<DesktopSettings />);

      await waitFor(() => expect(loggerWarnMock).toHaveBeenCalledTimes(4));
      const messages = loggerWarnMock.mock.calls.map((call) => call[0] as string);
      expect(messages.some((m) => m.includes("Failed to read autostart state") && m.includes("autostart broke"))).toBe(
        true
      );
      expect(messages.some((m) => m.includes("Failed to refresh backup status") && m.includes("status broke"))).toBe(
        true
      );
      expect(messages.some((m) => m.includes("Failed to refresh diagnostic logs") && m.includes("logs broke"))).toBe(
        true
      );
      expect(
        messages.some((m) => m.includes("Failed to refresh the command timing summary") && m.includes("summary broke"))
      ).toBe(true);
    });
  });

  describe("TMDB vault: save / unlock / lock", () => {
    it("disables Save until both a password and a non-blank token are present", async () => {
      render(<DesktopSettings />);
      const saveButton = screen.getByRole("button", { name: "Save" });
      expect(saveButton).toBeDisabled();

      fireEvent.change(screen.getByLabelText(/Vault password/), { target: { value: "hunter2" } });
      expect(saveButton).toBeDisabled();

      fireEvent.change(screen.getByLabelText(/New TMDB Bearer token/), { target: { value: "   " } });
      expect(saveButton).toBeDisabled();

      fireEvent.change(screen.getByLabelText(/New TMDB Bearer token/), { target: { value: "abc123" } });
      expect(saveButton).not.toBeDisabled();
    });

    it("Save calls tokenVault.save and shows the translated fallback success toast for a non-string result", async () => {
      render(<DesktopSettings />);
      fireEvent.change(screen.getByLabelText(/Vault password/), { target: { value: "hunter2" } });
      fireEvent.change(screen.getByLabelText(/New TMDB Bearer token/), { target: { value: "abc123" } });

      screen.getByRole("button", { name: "Save" }).click();

      await waitFor(() => expect(saveMock).toHaveBeenCalledWith("hunter2", "abc123"));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Operation complete.", variant: "success" })
      );
    });

    it("clears the password and token fields after a successful save, but keeps them when it fails", async () => {
      saveMock.mockRejectedValueOnce(new Error("boom"));
      render(<DesktopSettings />);
      const password = screen.getByLabelText(/Vault password/);
      const token = screen.getByLabelText(/New TMDB Bearer token/);
      fireEvent.change(password, { target: { value: "hunter2" } });
      fireEvent.change(token, { target: { value: "abc123" } });

      screen.getByRole("button", { name: "Save" }).click();
      await waitFor(() => expect(toastMock).toHaveBeenCalledWith(expect.objectContaining({ variant: "error" })));
      expect(password).toHaveValue("hunter2");
      expect(token).toHaveValue("abc123");

      screen.getByRole("button", { name: "Save" }).click();
      await waitFor(() => expect(password).toHaveValue(""));
      expect(token).toHaveValue("");
    });

    it("clears the password field after an unlock", async () => {
      unlockMock.mockResolvedValueOnce(true);
      render(<DesktopSettings />);
      const password = screen.getByLabelText(/Vault password/);
      fireEvent.change(password, { target: { value: "hunter2" } });

      screen.getByRole("button", { name: "Unlock" }).click();

      await waitFor(() => expect(password).toHaveValue(""));
    });

    it("Unlock (truthy resolution) shows the unlockSuccess toast", async () => {
      unlockMock.mockResolvedValueOnce(true);
      render(<DesktopSettings />);
      fireEvent.change(screen.getByLabelText(/Vault password/), { target: { value: "hunter2" } });

      screen.getByRole("button", { name: "Unlock" }).click();

      await waitFor(() => expect(unlockMock).toHaveBeenCalledWith("hunter2"));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Vault unlocked.", variant: "success" })
      );
    });

    it("Unlock (falsy resolution) shows the unlockNoToken toast", async () => {
      unlockMock.mockResolvedValueOnce(false);
      render(<DesktopSettings />);
      fireEvent.change(screen.getByLabelText(/Vault password/), { target: { value: "hunter2" } });

      screen.getByRole("button", { name: "Unlock" }).click();

      await waitFor(() => expect(unlockMock).toHaveBeenCalledWith("hunter2"));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({
          description: "Vault opened, but no token registered.",
          variant: "success",
        })
      );
    });

    it("run()'s error path logs via logger.warn and shows the translated fallback error toast", async () => {
      unlockMock.mockRejectedValueOnce(new Error("boom"));
      render(<DesktopSettings />);
      fireEvent.change(screen.getByLabelText(/Vault password/), { target: { value: "hunter2" } });

      screen.getByRole("button", { name: "Unlock" }).click();

      await waitFor(() => expect(loggerWarnMock).toHaveBeenCalledWith(expect.stringContaining("boom")));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Operation failed.", variant: "error" })
      );
    });

    it("Lock calls tokenVault.lock() directly, with no busy state or toast", async () => {
      render(<DesktopSettings />);
      screen.getByRole("button", { name: "Lock" }).click();

      expect(lockMock).toHaveBeenCalledTimes(1);
      expect(toastMock).not.toHaveBeenCalled();
    });
  });

  describe("inside Tauri on mobile (isDesktopApp false)", () => {
    it("hides autostart and check-for-updates but keeps check database, backup and diagnostics", async () => {
      isDesktopAppMock.mockReturnValue(false);
      render(<DesktopSettings />);

      await waitFor(() => expect(getLastBackupStatusMock).toHaveBeenCalledTimes(1));
      expect(screen.queryByRole("button", { name: "Launch at startup" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Check for updates" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Check database" })).toBeInTheDocument();
      expect(screen.getByText("Automatic backup")).toBeInTheDocument();
      expect(screen.getByText("Diagnostics (local log)")).toBeInTheDocument();

      await Promise.resolve();
      expect(isEnabledMock).not.toHaveBeenCalled();
    });
  });

  describe("keyboard shortcuts", () => {
    it("shows the current in-window and system-wide shortcuts, formatted for display", () => {
      render(<DesktopSettings />);

      expect(screen.getByRole("button", { name: "Palette (in window)" })).toHaveTextContent("Ctrl+K");
      expect(screen.getByRole("button", { name: "Palette (system-wide)" })).toHaveTextContent("Ctrl+Shift+K");
    });

    it("captures a new in-window shortcut and persists it", async () => {
      render(<DesktopSettings />);

      fireEvent.click(screen.getByRole("button", { name: "Palette (in window)" }));
      fireEvent.keyDown(screen.getByRole("button", { name: "Press a key combo…" }), { key: "j", ctrlKey: true });

      await waitFor(() =>
        expect(updatePreferenceMock).toHaveBeenCalledWith({ key: "commandPaletteShortcut", value: "mod+j" })
      );
    });

    it("shows a conflict error instead of saving when the new shortcut matches the other binding", async () => {
      render(<DesktopSettings />);

      fireEvent.click(screen.getByRole("button", { name: "Palette (in window)" }));
      fireEvent.keyDown(screen.getByRole("button", { name: "Press a key combo…" }), {
        key: "k",
        ctrlKey: true,
        shiftKey: true,
      });

      expect(await screen.findByText("The two shortcuts can't be the same.")).toBeInTheDocument();
      expect(updatePreferenceMock).not.toHaveBeenCalled();
    });

    it("disables the reset button once a shortcut is already at its default", () => {
      render(<DesktopSettings />);

      const resetButtons = screen.getAllByRole("button", { name: "Reset to default" });
      expect(resetButtons).toHaveLength(2);
      expect(resetButtons[0]).toBeDisabled();
      expect(resetButtons[1]).toBeDisabled();
    });

    it("shows an inline error and logs a warning when persisting the new shortcut fails", async () => {
      const error = new Error("preferences boom");
      updatePreferenceMock.mockRejectedValueOnce(error);
      render(<DesktopSettings />);

      fireEvent.click(screen.getByRole("button", { name: "Palette (in window)" }));
      fireEvent.keyDown(screen.getByRole("button", { name: "Press a key combo…" }), { key: "j", ctrlKey: true });

      expect(await screen.findByText("Couldn't update the shortcut. Try again.")).toBeInTheDocument();
      expect(loggerWarnMock).toHaveBeenCalledWith(expect.stringContaining("preferences boom"));
    });

    it("registers a new system-wide shortcut before persisting it", async () => {
      render(<DesktopSettings />);

      fireEvent.click(screen.getByRole("button", { name: "Palette (system-wide)" }));
      fireEvent.keyDown(screen.getByRole("button", { name: "Press a key combo…" }), {
        key: "j",
        ctrlKey: true,
        shiftKey: true,
      });

      await waitFor(() =>
        expect(updatePreferenceMock).toHaveBeenCalledWith({ key: "globalCommandPaletteShortcut", value: "mod+shift+j" })
      );
      expect(updateGlobalShortcutMock).toHaveBeenCalledWith("mod+shift+j");
    });

    it("shows an error and keeps the saved shortcut when the OS refuses the new system-wide one", async () => {
      updateGlobalShortcutMock.mockRejectedValueOnce(new Error("already taken by another app"));
      render(<DesktopSettings />);

      fireEvent.click(screen.getByRole("button", { name: "Palette (system-wide)" }));
      fireEvent.keyDown(screen.getByRole("button", { name: "Press a key combo…" }), {
        key: "j",
        ctrlKey: true,
        shiftKey: true,
      });

      expect(await screen.findByText("Couldn't update the shortcut. Try again.")).toBeInTheDocument();
      expect(loggerWarnMock).toHaveBeenCalledWith(expect.stringContaining("already taken by another app"));
      expect(updatePreferenceMock).not.toHaveBeenCalled();
    });

    it("puts the previous system-wide shortcut back when saving the new one fails", async () => {
      updatePreferenceMock.mockRejectedValueOnce(new Error("preferences boom"));
      render(<DesktopSettings />);

      fireEvent.click(screen.getByRole("button", { name: "Palette (system-wide)" }));
      fireEvent.keyDown(screen.getByRole("button", { name: "Press a key combo…" }), {
        key: "j",
        ctrlKey: true,
        shiftKey: true,
      });

      expect(await screen.findByText("Couldn't update the shortcut. Try again.")).toBeInTheDocument();
      expect(updateGlobalShortcutMock).toHaveBeenLastCalledWith("mod+shift+k");
    });

    it("logs, and still reports the failure, when the previous system-wide shortcut can't be put back either", async () => {
      updatePreferenceMock.mockRejectedValueOnce(new Error("preferences boom"));
      updateGlobalShortcutMock.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("restore refused"));
      render(<DesktopSettings />);

      fireEvent.click(screen.getByRole("button", { name: "Palette (system-wide)" }));
      fireEvent.keyDown(screen.getByRole("button", { name: "Press a key combo…" }), {
        key: "j",
        ctrlKey: true,
        shiftKey: true,
      });

      expect(await screen.findByText("Couldn't update the shortcut. Try again.")).toBeInTheDocument();
      expect(loggerWarnMock).toHaveBeenCalledWith(
        expect.stringContaining("Failed to restore the previous global shortcut: restore refused")
      );
    });

    it("falls back to the default shortcuts when the preferences don't carry them", () => {
      mockCommandPaletteShortcut = undefined;
      mockGlobalCommandPaletteShortcut = undefined;
      render(<DesktopSettings />);

      expect(screen.getByRole("button", { name: "Palette (in window)" })).toHaveTextContent("Ctrl+K");
      expect(screen.getByRole("button", { name: "Palette (system-wide)" })).toHaveTextContent("Ctrl+Shift+K");
    });

    it("resets a non-default global shortcut to its default", async () => {
      mockGlobalCommandPaletteShortcut = "mod+shift+j";
      render(<DesktopSettings />);

      const globalShortcutButton = screen.getByRole("button", { name: "Palette (system-wide)" });
      expect(globalShortcutButton).toHaveTextContent("Ctrl+Shift+J");

      const resetButtons = screen.getAllByRole("button", { name: "Reset to default" });
      fireEvent.click(resetButtons[1]!);

      await waitFor(() =>
        expect(updatePreferenceMock).toHaveBeenCalledWith({
          key: "globalCommandPaletteShortcut",
          value: "mod+shift+k",
        })
      );
    });
  });

  describe("autostart toggle", () => {
    it("enables autostart when currently off, then disables it on a second click", async () => {
      isEnabledMock.mockResolvedValue(false);
      render(<DesktopSettings />);

      const toggle = await screen.findByRole("button", { name: "Launch at startup" });
      expect(toggle).toHaveAttribute("aria-pressed", "false");

      toggle.click();

      await waitFor(() => expect(enableMock).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Autostart enabled.", variant: "success" })
      );
      const disableToggle = await screen.findByRole("button", { name: "Disable autostart" });
      expect(disableToggle).toHaveAttribute("aria-pressed", "true");

      disableToggle.click();

      await waitFor(() => expect(disableMock).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Autostart disabled.", variant: "success" })
      );
      expect(await screen.findByRole("button", { name: "Launch at startup" })).toHaveAttribute("aria-pressed", "false");
    });
  });

  describe("check for updates", () => {
    it("calls updateService.checkAndInstall and toasts its resolved message", async () => {
      checkAndInstallMock.mockResolvedValueOnce("Version 1.2.3 installed.");
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Check for updates" }).click();

      await waitFor(() => expect(checkAndInstallMock).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Version 1.2.3 installed.", variant: "success" })
      );
    });
  });

  describe("support report", () => {
    it("confirms an exported report, and stays quiet when the user cancels the save", async () => {
      exportSupportReportMock.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Export support report" }).click();
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Support report exported.", variant: "success" })
      );

      toastMock.mockClear();
      screen.getByRole("button", { name: "Export support report" }).click();
      await waitFor(() => expect(exportSupportReportMock).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.getByRole("button", { name: "Export support report" })).toBeEnabled());
      expect(toastMock).not.toHaveBeenCalled();
    });

    it("logs a failed export and shows a translated error", async () => {
      exportSupportReportMock.mockRejectedValueOnce(new Error("disk full"));
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Export support report" }).click();

      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({
          description: "Couldn't export the support report. Try again.",
          variant: "error",
        })
      );
      expect(loggerWarnMock).toHaveBeenCalledWith(expect.stringContaining("disk full"));
    });
  });

  describe("check database", () => {
    it("shows the healthy message without the raw check output", async () => {
      checkDataIntegrityMock.mockResolvedValueOnce({ healthy: true, detail: "0 issues found" });
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Check database" }).click();

      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({
          description: "Database healthy.",
          variant: "success",
        })
      );
    });

    it("shows a translated damaged message and keeps the raw SQLite detail out of the toast", async () => {
      checkDataIntegrityMock.mockResolvedValueOnce({ healthy: false, detail: "3 orphan rows" });
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Check database" }).click();

      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({
          description: "Database damaged. Details are in the diagnostics log.",
          variant: "success",
        })
      );
    });
  });

  describe("emergency backup", () => {
    it("creates a forced backup then refreshes the backup status a second time", async () => {
      render(<DesktopSettings />);
      await waitFor(() => expect(getLastBackupStatusMock).toHaveBeenCalledTimes(1));

      screen.getByRole("button", { name: "Emergency backup" }).click();

      await waitFor(() => expect(createAutomaticBackupMock).toHaveBeenCalledWith(true));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Emergency backup updated.", variant: "success" })
      );
      await waitFor(() => expect(getLastBackupStatusMock).toHaveBeenCalledTimes(2));
    });
  });

  describe("automatic backup frequency", () => {
    it("changing the frequency select updates the preference", async () => {
      render(<DesktopSettings />);

      const select = screen.getByLabelText("Automatic backup frequency");
      expect(selectedValue(select)).toBe(String("daily"));

      chooseSelectValue(select, "weekly");

      await waitFor(() =>
        expect(updatePreferenceMock).toHaveBeenCalledWith({ key: "backupFrequency", value: "weekly" })
      );
    });

    it("defaults to daily when the preference hasn't loaded yet", () => {
      mockBackupFrequency = undefined;
      render(<DesktopSettings />);

      expect(selectedValue(screen.getByLabelText("Automatic backup frequency"))).toBe(String("daily"));
    });

    it("reflects the currently stored frequency", () => {
      mockBackupFrequency = "off";
      render(<DesktopSettings />);

      expect(selectedValue(screen.getByLabelText("Automatic backup frequency"))).toBe(String("off"));
      mockBackupFrequency = "daily";
    });
  });

  describe("backupStatus render ternary", () => {
    it("renders nothing when backupStatus is null", async () => {
      getLastBackupStatusMock.mockResolvedValue(null);
      render(<DesktopSettings />);
      await waitFor(() => expect(getLastBackupStatusMock).toHaveBeenCalledTimes(1));

      expect(screen.queryByText(/automatic backup/i, { selector: "p" })).not.toBeInTheDocument();
    });

    it("renders the failed message with destructive styling when failed is true", async () => {
      getLastBackupStatusMock.mockResolvedValue({ exportedAt: null, failed: true });
      render(<DesktopSettings />);

      const message = await screen.findByText(
        "The last automatic backup attempt failed — retry with Emergency backup."
      );
      expect(message).toHaveClass("text-destructive");
    });

    it("renders the success message with a formatted relative date when failed is false and exportedAt is set", async () => {
      getLastBackupStatusMock.mockResolvedValue({ exportedAt: "2026-08-18T00:00:00.000Z", failed: false });
      render(<DesktopSettings />);

      const message = await screen.findByText("Last automatic backup: 3 days ago.");
      expect(message).toHaveClass("text-muted-foreground");
      expect(formatRelativeDateMock).toHaveBeenCalledWith("2026-08-18T00:00:00.000Z");
    });

    it("renders the noBackupYet message when failed is false and exportedAt is null", async () => {
      getLastBackupStatusMock.mockResolvedValue({ exportedAt: null, failed: false });
      render(<DesktopSettings />);

      expect(await screen.findByText("No automatic backup yet.")).toBeInTheDocument();
    });
  });

  describe("restore flow", () => {
    it("startRestore shows an error toast and never opens the dialog when there is no automatic backup", async () => {
      getAutomaticBackupInfoMock.mockResolvedValueOnce(null);
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Restore backup" }).click();

      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({
          description: "No automatic backup was found.",
          variant: "error",
        })
      );
      expect(screen.queryByText("Restore the automatic backup?")).not.toBeInTheDocument();
    });

    it("startRestore reports a backup that can't be read instead of failing silently", async () => {
      getAutomaticBackupInfoMock.mockRejectedValueOnce(new Error("unreadable folder"));
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Restore backup" }).click();

      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({
          description: "Operation failed.",
          variant: "error",
        })
      );
      expect(loggerWarnMock).toHaveBeenCalledWith(expect.stringContaining("unreadable folder"));
      expect(screen.queryByText("Restore the automatic backup?")).not.toBeInTheDocument();
    });

    it("startRestore opens the ConfirmDialog with the backup date when info is found", async () => {
      getAutomaticBackupInfoMock.mockResolvedValueOnce({ exportedAt: "2026-08-10T00:00:00.000Z" });
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Restore backup" }).click();

      expect(await screen.findByText("Restore the automatic backup?")).toBeInTheDocument();
      expect(formatRelativeDateMock).toHaveBeenCalledWith("2026-08-10T00:00:00.000Z");
    });

    it("confirmRestore success: restores and reloads the page", async () => {
      getAutomaticBackupInfoMock.mockResolvedValueOnce({ exportedAt: "2026-08-10T00:00:00.000Z" });
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Restore backup" }).click();
      await screen.findByText("Restore the automatic backup?");

      const dialogButtons = screen.getAllByRole("button", { name: "Restore backup" });
      dialogButtons[dialogButtons.length - 1]!.click();

      await waitFor(() => expect(restoreAutomaticBackupMock).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(window.location.reload).toHaveBeenCalledTimes(1));
    });

    it("confirmRestore failure: resets state, logs, shows an error toast, closes the dialog, and never reloads", async () => {
      getAutomaticBackupInfoMock.mockResolvedValueOnce({ exportedAt: "2026-08-10T00:00:00.000Z" });
      restoreAutomaticBackupMock.mockRejectedValueOnce(new Error("disk full"));
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Restore backup" }).click();
      await screen.findByText("Restore the automatic backup?");

      const dialogButtons = screen.getAllByRole("button", { name: "Restore backup" });
      dialogButtons[dialogButtons.length - 1]!.click();

      await waitFor(() => expect(loggerWarnMock).toHaveBeenCalledWith(expect.stringContaining("disk full")));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Operation failed.", variant: "error" })
      );
      await waitFor(() => expect(screen.queryByText("Restore the automatic backup?")).not.toBeInTheDocument());
      expect(window.location.reload).not.toHaveBeenCalled();
    });

    it("the ConfirmDialog closes via onOpenChange when not restoring (e.g. Escape before confirming)", async () => {
      getAutomaticBackupInfoMock.mockResolvedValueOnce({ exportedAt: "2026-08-10T00:00:00.000Z" });
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Restore backup" }).click();
      await screen.findByText("Restore the automatic backup?");

      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

      await waitFor(() => expect(screen.queryByText("Restore the automatic backup?")).not.toBeInTheDocument());
      expect(restoreAutomaticBackupMock).not.toHaveBeenCalled();
    });

    it("the ConfirmDialog refuses to close while isRestoring is true", async () => {
      getAutomaticBackupInfoMock.mockResolvedValueOnce({ exportedAt: "2026-08-10T00:00:00.000Z" });
      let resolveRestore!: () => void;
      restoreAutomaticBackupMock.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveRestore = resolve;
          })
      );
      render(<DesktopSettings />);

      screen.getByRole("button", { name: "Restore backup" }).click();
      await screen.findByText("Restore the automatic backup?");

      const dialogButtons = screen.getAllByRole("button", { name: "Restore backup" });
      dialogButtons[dialogButtons.length - 1]!.click();

      await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled());

      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      expect(screen.getByText("Restore the automatic backup?")).toBeInTheDocument();

      resolveRestore();
      await waitFor(() => expect(window.location.reload).toHaveBeenCalledTimes(1));
    });
  });

  describe("diagnostics", () => {
    it("refresh calls logger.readRecent() again", async () => {
      render(<DesktopSettings />);
      await waitFor(() => expect(readRecentMock).toHaveBeenCalledTimes(1));

      screen.getByRole("button", { name: "Refresh" }).click();

      await waitFor(() => expect(readRecentMock).toHaveBeenCalledTimes(2));
    });

    it("copy is disabled with no logs, enabled once logs load, and writes them to the clipboard", async () => {
      readRecentMock.mockResolvedValue(["[info] started", "[warn] something"]);
      render(<DesktopSettings />);

      const copyButton = await screen.findByRole("button", { name: "Copy" });
      await waitFor(() => expect(copyButton).not.toBeDisabled());

      copyButton.click();

      await waitFor(() =>
        expect(navigator.clipboard.writeText).toHaveBeenCalledWith("[info] started\n[warn] something")
      );
    });

    it("copy is disabled while logLines is empty/null", async () => {
      readRecentMock.mockResolvedValue(null);
      render(<DesktopSettings />);
      await waitFor(() => expect(readRecentMock).toHaveBeenCalledTimes(1));

      expect(screen.getByRole("button", { name: "Copy" })).toBeDisabled();
    });

    it("clear is disabled while there are no logs, then succeeds: calls clear() and re-reads logs", async () => {
      readRecentMock.mockResolvedValueOnce(["[info] one"]);
      render(<DesktopSettings />);

      const clearButton = await screen.findByRole("button", { name: "Clear" });
      await waitFor(() => expect(clearButton).not.toBeDisabled());

      readRecentMock.mockResolvedValueOnce([]);
      clearButton.click();

      // Scoped to the dialog: the page's own "Clear" trigger stays mounted
      // behind it and shares the exact same accessible name as the confirm
      // button (both read desktop.diagnosticsClear).
      const dialog = await screen.findByRole("dialog");
      within(dialog).getByRole("button", { name: "Clear" }).click();

      await waitFor(() => expect(clearMock).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(readRecentMock).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Operation complete.", variant: "success" })
      );
    });

    it("clear failure: logs via logger.error internally, then the outer run() catch logs via logger.warn and shows an error toast", async () => {
      readRecentMock.mockResolvedValueOnce(["[info] one"]);
      render(<DesktopSettings />);

      const clearButton = await screen.findByRole("button", { name: "Clear" });
      await waitFor(() => expect(clearButton).not.toBeDisabled());

      clearMock.mockRejectedValueOnce(new Error("clear failed"));
      clearButton.click();

      const dialog = await screen.findByRole("dialog");
      within(dialog).getByRole("button", { name: "Clear" }).click();

      await waitFor(() => expect(loggerErrorMock).toHaveBeenCalledWith(expect.stringContaining("clear failed")));
      await waitFor(() => expect(loggerWarnMock).toHaveBeenCalledWith(expect.stringContaining("clear failed")));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith({ description: "Operation failed.", variant: "error" })
      );
    });

    it("canceling the clear-logs confirmation never calls clear()", async () => {
      readRecentMock.mockResolvedValueOnce(["[info] one"]);
      render(<DesktopSettings />);

      const clearButton = await screen.findByRole("button", { name: "Clear" });
      await waitFor(() => expect(clearButton).not.toBeDisabled());
      clearButton.click();

      const dialog = await screen.findByRole("dialog");
      within(dialog).getByRole("button", { name: "Cancel" }).click();

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(clearMock).not.toHaveBeenCalled();
    });

    it("renders the log lines in a <pre> when present, and the empty placeholder otherwise", async () => {
      readRecentMock.mockResolvedValueOnce(["line one", "line two"]);
      const { container } = render(<DesktopSettings />);

      await waitFor(() =>
        expect(container.querySelector("pre")).toHaveTextContent("line one\nline two", { normalizeWhitespace: false })
      );

      readRecentMock.mockResolvedValueOnce(null);
      screen.getByRole("button", { name: "Refresh" }).click();

      await waitFor(() => expect(screen.getByText("No log entries yet.")).toBeInTheDocument());
      expect(container.querySelector("pre")).not.toBeInTheDocument();
    });
  });

  describe("command timing summary", () => {
    it("renders the empty placeholder when no commands have been recorded", async () => {
      render(<DesktopSettings />);
      fireEvent.click(screen.getByRole("button", { name: /Command timing summary/ }));

      await waitFor(() => expect(exportSummaryMock).toHaveBeenCalledTimes(1));
      expect(screen.getByText("No timed commands recorded yet.")).toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });

    it("renders one row per command, sorted by p95 descending, and refresh re-fetches the summary", async () => {
      exportSummaryMock.mockResolvedValue({
        commands: [
          {
            layer: "backend",
            command: "list_library",
            count: 10,
            errorCount: 0,
            avgDurationMs: 4.2,
            p95DurationMs: 8,
            maxDurationMs: 12,
          },
          {
            layer: "backend",
            command: "get_stats_overview",
            count: 3,
            errorCount: 1,
            avgDurationMs: 50,
            p95DurationMs: 220,
            maxDurationMs: 250,
          },
        ],
        totalLinesParsed: 13,
      });
      render(<DesktopSettings />);
      fireEvent.click(screen.getByRole("button", { name: /Command timing summary/ }));

      await waitFor(() => expect(screen.getByRole("table")).toBeInTheDocument());
      const rows = screen.getAllByRole("row").slice(1); // drop the header row
      expect(rows[0]).toHaveTextContent("get_stats_overview");
      expect(rows[0]).toHaveTextContent("220");
      expect(rows[1]).toHaveTextContent("list_library");

      exportSummaryMock.mockResolvedValueOnce({ commands: [], totalLinesParsed: 0 });
      screen.getByRole("button", { name: "Refresh summary" }).click();

      await waitFor(() => expect(exportSummaryMock).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.getByText("No timed commands recorded yet.")).toBeInTheDocument());
    });

    it("copy as JSON is disabled with no data and writes the summary to the clipboard once loaded", async () => {
      const summary = {
        commands: [
          {
            layer: "backend",
            command: "list_library",
            count: 1,
            errorCount: 0,
            avgDurationMs: 4,
            p95DurationMs: 4,
            maxDurationMs: 4,
          },
        ],
        totalLinesParsed: 1,
      };
      exportSummaryMock.mockResolvedValueOnce({ commands: [], totalLinesParsed: 0 }).mockResolvedValueOnce(summary);
      render(<DesktopSettings />);
      fireEvent.click(screen.getByRole("button", { name: /Command timing summary/ }));

      expect(screen.getByRole("button", { name: "Copy as JSON" })).toBeDisabled();

      screen.getByRole("button", { name: "Refresh summary" }).click();
      const copyButton = await screen.findByRole("button", { name: "Copy as JSON" });
      await waitFor(() => expect(copyButton).not.toBeDisabled());

      copyButton.click();

      await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(JSON.stringify(summary, null, 2)));
    });
  });
});
