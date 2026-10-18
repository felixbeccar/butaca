import { describe, expect, it } from "vitest";
import { parseHistory, parseNetflixDate, splitSeries } from "./netflix";

describe("splitSeries", () => {
  it("detects English and Spanish season markers", () => {
    expect(splitSeries("Breaking Bad: Season 1: Pilot")).toEqual({ show: "Breaking Bad", isSeries: true });
    expect(splitSeries("La casa de papel: Parte 1: Episodio 1")).toEqual({ show: "La casa de papel", isSeries: true });
    expect(splitSeries("The Crown: Temporada 2: Misadventure")).toEqual({ show: "The Crown", isSeries: true });
    expect(splitSeries("Baby Reindeer: Limited Series: Episode 3")).toEqual({ show: "Baby Reindeer", isSeries: true });
  });
  it("leaves movies alone", () => {
    expect(splitSeries("Mission: Impossible")).toEqual({ show: "Mission: Impossible", isSeries: false });
    expect(splitSeries("Roma")).toEqual({ show: "Roma", isSeries: false });
  });
});

describe("parseNetflixDate", () => {
  it("handles Spanish D/M/YY, US M/D/YY and ISO", () => {
    expect(parseNetflixDate("17/10/26")).toBe("2026-10-17");
    expect(parseNetflixDate("3/4/24")).toBe("2024-04-03");
    expect(parseNetflixDate("10/17/26")).toBe("2026-10-17");
    expect(parseNetflixDate("2024-01-02 21:33:12")).toBe("2024-01-02");
    expect(parseNetflixDate("garbage")).toBeNull();
  });
});

describe("parseHistory", () => {
  it("groups episodes of the simple export", () => {
    const { items, profiles } = parseHistory([
      { Title: "Breaking Bad: Season 1: Pilot", Date: "01/02/24" },
      { Title: "Breaking Bad: Season 1: Cat's in the Bag...", Date: "02/02/24" },
      { Title: "Roma", Date: "05/01/24" },
      { Title: "Mission: Impossible", Date: "06/01/24" },
    ]);
    expect(profiles).toEqual([]);
    const bb = items.find((i) => i.name === "Breaking Bad")!;
    expect(bb).toMatchObject({ kind: "tv", plays: 2, lastWatched: "2024-02-02" });
    expect(items.find((i) => i.name === "Roma")!.kind).toBe("movie");
    expect(items.find((i) => i.name === "Mission: Impossible")!.kind).toBe("unknown");
  });

  it("treats a repeated colon prefix as a series", () => {
    const { items } = parseHistory([
      { Title: "Paquita Salas: Ep 1", Date: "01/01/24" },
      { Title: "Paquita Salas: Ep 2", Date: "02/01/24" },
      { Title: "Paquita Salas: Ep 3", Date: "03/01/24" },
    ]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ name: "Paquita Salas", kind: "tv", plays: 3 });
  });

  it("filters the full export by profile and skips trailers and short views", () => {
    const rows = [
      { "Profile Name": "Felix", "Start Time": "2024-03-01 21:00:00", Duration: "00:45:00", Title: "Slow Horses: Season 1: Failure's Contagious", "Supplemental Video Type": "" },
      { "Profile Name": "Felix", "Start Time": "2024-03-02 21:00:00", Duration: "00:01:00", Title: "Roma", "Supplemental Video Type": "" },
      { "Profile Name": "Felix", "Start Time": "2024-03-02 21:00:00", Duration: "00:02:30", Title: "Dune", "Supplemental Video Type": "TRAILER" },
      { "Profile Name": "Ceci", "Start Time": "2024-03-03 21:00:00", Duration: "01:45:00", Title: "Past Lives", "Supplemental Video Type": "" },
    ];
    const res = parseHistory(rows, "Felix");
    expect(res.profiles).toEqual(["Felix", "Ceci"]);
    expect(res.items.map((i) => i.name)).toEqual(["Slow Horses"]);
  });
});
