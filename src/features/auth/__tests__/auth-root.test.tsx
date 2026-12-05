import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
const tauriMock = vi.hoisted(() => ({ isTauri: false }));
vi.mock("@/shared/lib/platform", () => ({ isTauriApp: () => tauriMock.isTauri }));

import { AuthRoot } from "../auth-root";

vi.mock("@/features/auth/clerk-app-provider", () => ({
  ClerkAppProvider: ({ children }: PropsWithChildren) => <div data-testid="clerk-app-provider">{children}</div>,
}));
vi.mock("@/features/auth/auth-provider", () => ({
  AuthProvider: ({ children }: PropsWithChildren) => <div data-testid="auth-provider">{children}</div>,
}));
vi.mock("@/features/auth/auth-gate", () => ({
  AuthGate: ({ children }: PropsWithChildren) => <div data-testid="auth-gate">{children}</div>,
}));
vi.mock("@/features/auth/profile-gate", () => ({
  ProfileGate: ({ children }: PropsWithChildren) => <div data-testid="profile-gate">{children}</div>,
}));
vi.mock("@/features/onboarding", () => ({
  OnboardingGate: ({ children }: PropsWithChildren) => <div data-testid="onboarding-gate">{children}</div>,
}));

describe("AuthRoot", () => {
  afterEach(() => {
    tauriMock.isTauri = false;
    window.history.pushState({}, "", "/");
  });

  it("nests ClerkAppProvider > AuthProvider > AuthGate > ProfileGate > OnboardingGate around its children", () => {
    render(
      <AuthRoot>
        <div data-testid="app-content" />
      </AuthRoot>
    );

    const clerkAppProvider = screen.getByTestId("clerk-app-provider");
    const provider = screen.getByTestId("auth-provider");
    const gate = screen.getByTestId("auth-gate");
    const profileGate = screen.getByTestId("profile-gate");
    const onboardingGate = screen.getByTestId("onboarding-gate");
    const content = screen.getByTestId("app-content");

    expect(clerkAppProvider).toContainElement(provider);
    expect(provider).toContainElement(gate);
    expect(gate).toContainElement(profileGate);
    expect(profileGate).toContainElement(onboardingGate);
    expect(onboardingGate).toContainElement(content);
  });

  it("lets the design-system catalog through the gates in a browser, since it reads no personal data", () => {
    window.history.pushState({}, "", "/design-system");
    render(
      <AuthRoot>
        <div data-testid="app-content" />
      </AuthRoot>
    );

    expect(screen.getByTestId("auth-provider")).toContainElement(screen.getByTestId("app-content"));
    expect(screen.queryByTestId("auth-gate")).not.toBeInTheDocument();
    expect(screen.queryByTestId("profile-gate")).not.toBeInTheDocument();
  });

  it("keeps every gate on the catalog path inside the Tauri window", () => {
    tauriMock.isTauri = true;
    window.history.pushState({}, "", "/design-system");
    render(
      <AuthRoot>
        <div data-testid="app-content" />
      </AuthRoot>
    );

    expect(screen.getByTestId("profile-gate")).toContainElement(screen.getByTestId("app-content"));
  });

  it("keeps every gate on any other path in a browser", () => {
    window.history.pushState({}, "", "/library");
    render(
      <AuthRoot>
        <div data-testid="app-content" />
      </AuthRoot>
    );

    expect(screen.getByTestId("auth-gate")).toBeInTheDocument();
  });
});
