import { describe, expect, it } from "vitest";
import { titleProviders } from "./services";

const netflix = { id: 8, name: "Netflix", logo: null };
const movistar = { id: 149, name: "Movistar Plus+", logo: null };
const prime = { id: 119, name: "Amazon Prime Video", logo: null };

describe("titleProviders", () => {
  it("removes services we've ruled out and adds ones we've confirmed", () => {
    expect(titleProviders({ providers: [netflix, movistar], hiddenProviderIds: [149], manualProviders: [prime] })).toEqual([netflix, prime]);
  });
  it("doesn't duplicate a confirmed service TMDB already lists", () => {
    expect(titleProviders({ providers: [netflix], manualProviders: [netflix] })).toEqual([netflix]);
  });
});
