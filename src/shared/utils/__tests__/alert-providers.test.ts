import { describe, expect, it } from "vitest";
import { ANY_PROVIDER_ID, alertProviderMode, matchAlertProviderIds, providerIdsForMode } from "../alert-providers";

describe("matchAlertProviderIds", () => {
  it("keeps only the providers the alert selected", () => {
    expect(matchAlertProviderIds([8], [119], [8, 119, 337])).toEqual([8]);
  });

  it("falls back to the profile's own services when the alert selected none", () => {
    expect(matchAlertProviderIds([], [119], [8, 119])).toEqual([119]);
  });

  it("accepts any provider when neither the alert nor the profile names one", () => {
    expect(matchAlertProviderIds([], [], [8, 119])).toEqual([8, 119]);
  });

  it("is empty when nothing offers the title", () => {
    expect(matchAlertProviderIds([8], [], [])).toEqual([]);
    expect(matchAlertProviderIds([], [], [])).toEqual([]);
  });

  it("accepts every provider offering the title when the alert is set to any service", () => {
    expect(matchAlertProviderIds([ANY_PROVIDER_ID], [119], [8, 119, 337])).toEqual([8, 119, 337]);
  });

  it("never hands back the caller's own array", () => {
    const current = [8];
    expect(matchAlertProviderIds([], [], current)).not.toBe(current);
  });
});

describe("alertProviderMode", () => {
  it("reads an empty list as the profile's own services", () => {
    expect(alertProviderMode([])).toBe("mine");
  });

  it("reads the reserved id as any service", () => {
    expect(alertProviderMode([ANY_PROVIDER_ID])).toBe("any");
  });

  it("reads any other list as a custom set", () => {
    expect(alertProviderMode([8, 119])).toBe("custom");
  });
});

describe("providerIdsForMode", () => {
  it("stores the reserved id for any service and nothing for the profile's services", () => {
    expect(providerIdsForMode("any", [8])).toEqual([ANY_PROVIDER_ID]);
    expect(providerIdsForMode("mine", [8])).toEqual([]);
  });

  it("stores the picked providers for a custom set, never the reserved id", () => {
    expect(providerIdsForMode("custom", [8, ANY_PROVIDER_ID, 119])).toEqual([8, 119]);
    expect(providerIdsForMode("custom")).toEqual([]);
  });

  it("round-trips through alertProviderMode", () => {
    expect(alertProviderMode(providerIdsForMode("any"))).toBe("any");
    expect(alertProviderMode(providerIdsForMode("mine"))).toBe("mine");
    expect(alertProviderMode(providerIdsForMode("custom", [8]))).toBe("custom");
  });
});
