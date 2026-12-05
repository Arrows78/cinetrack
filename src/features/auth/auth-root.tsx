import type { PropsWithChildren } from "react";
import { ClerkAppProvider } from "@/features/auth/clerk-app-provider";
import { AuthGate } from "@/features/auth/auth-gate";
import { AuthProvider } from "@/features/auth/auth-provider";
import { ProfileGate } from "@/features/auth/profile-gate";
import { OnboardingGate } from "@/features/onboarding";
import { isTauriApp } from "@/shared/lib/platform";

const DESIGN_SYSTEM_PATH = "/design-system";

// The token/component catalog reads no personal data, so outside the Tauri
// window (where every local read fails by design, see CLAUDE.md) it must not
// sit behind the sign-in, profile and onboarding gates: they would answer with
// "Unable to open local data" before the page is ever reached. Inside the app
// no screen links to it and the gates apply as for any page.
function isStandaloneCatalog(): boolean {
  return !isTauriApp() && window.location.pathname.replace(/\/+$/, "") === DESIGN_SYSTEM_PATH;
}

export function AuthRoot({ children }: PropsWithChildren) {
  const standaloneCatalog = isStandaloneCatalog();
  return (
    <ClerkAppProvider>
      <AuthProvider>
        {standaloneCatalog ? (
          children
        ) : (
          <AuthGate>
            <ProfileGate>
              <OnboardingGate>{children}</OnboardingGate>
            </ProfileGate>
          </AuthGate>
        )}
      </AuthProvider>
    </ClerkAppProvider>
  );
}
