import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "@/i18n";
import { AvailabilityAlertButton } from "../availability-alert-button";
import type { MediaSummary } from "@/types/media";

const useAvailabilityAlertMock = vi.fn();
vi.mock("@/features/availability/use-availability-alerts", () => ({
  useAvailabilityAlert: (...args: unknown[]) => useAvailabilityAlertMock(...args),
}));

const usePreferencesMock = vi.fn();
vi.mock("@/features/preferences/use-preferences", () => ({
  usePreferences: () => usePreferencesMock(),
}));

const requestPermissionMock = vi.fn();
vi.mock("@/features/desktop", () => ({
  notificationService: { requestPermission: (...args: unknown[]) => requestPermissionMock(...args) },
}));

const toastMock = vi.fn();
vi.mock("@/components/ui/use-toast", () => ({ toast: (...args: unknown[]) => toastMock(...args) }));

const media: MediaSummary = {
  id: 1,
  mediaType: "movie",
  title: "Dune",
  overview: "",
  genres: [],
  cast: [],
};

const toggleMock = vi.fn();
const saveMock = vi.fn();

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

beforeEach(() => {
  useAvailabilityAlertMock
    .mockReset()
    .mockReturnValue({ data: null, toggle: toggleMock, save: saveMock, isSaving: false });
  usePreferencesMock.mockReset().mockReturnValue({ data: { region: "FR", preferredProviderIds: [] } });
  requestPermissionMock.mockReset().mockResolvedValue(true);
  toastMock.mockReset();
  toggleMock.mockReset().mockResolvedValue(undefined);
  saveMock.mockReset().mockResolvedValue(undefined);
});

describe("AvailabilityAlertButton", () => {
  it("creates the alert directly when notifications are already permitted", async () => {
    render(<AvailabilityAlertButton media={media} />);

    fireEvent.click(screen.getByRole("button", { name: "Availability alert" }));

    await waitFor(() => expect(toggleMock).toHaveBeenCalledTimes(1));
    expect(toastMock).not.toHaveBeenCalled();
  });

  it("shows a translated error and never toggles the alert when notification permission is denied", async () => {
    requestPermissionMock.mockResolvedValue(false);
    render(<AvailabilityAlertButton media={media} />);

    fireEvent.click(screen.getByRole("button", { name: "Availability alert" }));

    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith(
        expect.objectContaining({ description: i18n.t("availability.notificationPermissionDenied") })
      )
    );
    expect(toggleMock).not.toHaveBeenCalled();
  });

  it("does not re-request permission to disable an already-enabled alert", async () => {
    useAvailabilityAlertMock.mockReturnValue({
      data: { id: "alert-1" },
      toggle: toggleMock,
      save: saveMock,
      isSaving: false,
    });
    render(<AvailabilityAlertButton media={media} />);

    fireEvent.click(screen.getByRole("button", { name: "Disable alert" }));

    await waitFor(() => expect(toggleMock).toHaveBeenCalledTimes(1));
    expect(requestPermissionMock).not.toHaveBeenCalled();
    expect(toastMock).not.toHaveBeenCalled();
  });
  it("creates the quick alert on the profile's own services, never a copy of them", () => {
    usePreferencesMock.mockReturnValue({ data: { region: "FR", preferredProviderIds: [8, 119] } });
    render(<AvailabilityAlertButton media={media} />);

    expect(useAvailabilityAlertMock).toHaveBeenCalledWith(media, "FR", []);
  });

  it("opens the editor and saves an alert for any streaming service", async () => {
    render(<AvailabilityAlertButton media={media} />);

    fireEvent.click(screen.getByRole("button", { name: "Choose streaming services for the alert" }));
    fireEvent.click(screen.getByRole("radio", { name: /Any streaming service/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save alert" }));

    await waitFor(() => expect(saveMock).toHaveBeenCalledWith([0]));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("asks for notification permission before the editor creates a new alert", async () => {
    requestPermissionMock.mockResolvedValue(false);
    render(<AvailabilityAlertButton media={media} />);

    fireEvent.click(screen.getByRole("button", { name: "Choose streaming services for the alert" }));
    fireEvent.click(screen.getByRole("button", { name: "Save alert" }));

    await waitFor(() => expect(toastMock).toHaveBeenCalled());
    expect(saveMock).not.toHaveBeenCalled();
  });

  it("does not ask for permission again when the editor updates an existing alert", async () => {
    useAvailabilityAlertMock.mockReturnValue({
      data: { id: "alert-1", providerIds: [8] },
      toggle: toggleMock,
      save: saveMock,
      isSaving: false,
    });
    render(<AvailabilityAlertButton media={media} />);

    fireEvent.click(screen.getByRole("button", { name: "Choose streaming services for the alert" }));
    // The stored selection is a custom set, so it opens on "Specific services" with Netflix pressed.
    expect(screen.getByRole("radio", { name: /Specific services/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "Netflix" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Disney+" }));
    fireEvent.click(screen.getByRole("button", { name: "Save alert" }));

    await waitFor(() => expect(saveMock).toHaveBeenCalledWith([8, 337]));
    expect(requestPermissionMock).not.toHaveBeenCalled();
  });

  it("keeps Save disabled for a custom set until one service is picked", () => {
    render(<AvailabilityAlertButton media={media} />);

    fireEvent.click(screen.getByRole("button", { name: "Choose streaming services for the alert" }));
    fireEvent.click(screen.getByRole("radio", { name: /Specific services/ }));

    expect(screen.getByRole("button", { name: "Save alert" })).toBeDisabled();
    expect(screen.getByText("Pick at least one service.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Max" }));
    expect(screen.getByRole("button", { name: "Save alert" })).toBeEnabled();
  });

  it("explains that 'my services' behaves like any service while none are picked in Settings", () => {
    render(<AvailabilityAlertButton media={media} />);

    fireEvent.click(screen.getByRole("button", { name: "Choose streaming services for the alert" }));

    expect(screen.getByRole("radio", { name: /My streaming services/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/You haven't picked any yet/)).toBeInTheDocument();
  });

  it("says how many services 'my services' follows once some are picked", () => {
    usePreferencesMock.mockReturnValue({ data: { region: "FR", preferredProviderIds: [8, 119] } });
    render(<AvailabilityAlertButton media={media} />);

    fireEvent.click(screen.getByRole("button", { name: "Choose streaming services for the alert" }));

    expect(screen.getByText("Follows the 2 services you picked in Settings.")).toBeInTheDocument();
  });

  it("tells the user, and keeps the editor open, when saving fails", async () => {
    saveMock.mockRejectedValue(new Error("boom"));
    render(<AvailabilityAlertButton media={media} />);

    fireEvent.click(screen.getByRole("button", { name: "Choose streaming services for the alert" }));
    fireEvent.click(screen.getByRole("button", { name: "Save alert" }));

    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith(
        expect.objectContaining({ description: i18n.t("availability.editorSaveFailed") })
      )
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("starts over from the stored selection when the editor is reopened", () => {
    render(<AvailabilityAlertButton media={media} />);
    const open = () => fireEvent.click(screen.getByRole("button", { name: "Choose streaming services for the alert" }));

    open();
    fireEvent.click(screen.getByRole("radio", { name: /Any streaming service/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    open();

    expect(screen.getByRole("radio", { name: /My streaming services/ })).toHaveAttribute("aria-checked", "true");
  });
});
