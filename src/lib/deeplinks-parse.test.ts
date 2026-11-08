import { describe, expect, it } from "vitest";
import { parseStreamingAvailability, parseWatchmode } from "./deeplinks-parse";

describe("parseStreamingAvailability", () => {
  it("picks subscription links for our services in the region", () => {
    const show = {
      streamingOptions: {
        es: [
          { service: { id: "netflix", name: "Netflix" }, type: "subscription", link: "https://www.netflix.com/title/80057281/", videoLink: "https://www.netflix.com/watch/80057281" },
          { service: { id: "prime", name: "Prime Video" }, type: "subscription", link: "https://www.primevideo.com/detail/0ABC123DEF/" },
          { service: { id: "apple", name: "Apple TV" }, type: "rent", link: "https://tv.apple.com/es/show/x/umc.cmc.1" },
          { service: { id: "disney", name: "Disney+" }, type: "subscription", link: "https://www.disneyplus.com/series/x" },
        ],
        us: [{ service: { id: "hulu", name: "Hulu" }, type: "subscription", link: "https://hulu.com/x" }],
      },
    };
    expect(parseStreamingAvailability(show, "ES")).toEqual([
      { service: "netflix", name: "Netflix", url: "https://www.netflix.com/watch/80057281", alt: "https://www.netflix.com/title/80057281/" },
      { service: "prime", name: "Prime Video", url: "https://www.primevideo.com/detail/0ABC123DEF/" },
    ]);
  });

  it("handles missing data", () => {
    expect(parseStreamingAvailability({}, "ES")).toEqual([]);
    expect(parseStreamingAvailability(null, "ES")).toEqual([]);
  });
});

describe("parseWatchmode", () => {
  it("ignores the free plan's placeholder text", () => {
    const sources = [
      { name: "Netflix", type: "sub", region: "ES", web_url: "Deeplinks available for paid plans only.", android_url: "Deeplinks available for paid plans only." },
      { name: "Amazon Prime Video", type: "sub", region: "ES", web_url: "https://www.primevideo.com/detail/0ABC/" },
    ];
    expect(parseWatchmode(sources, "ES")).toEqual([{ service: "prime", name: "Amazon Prime Video", url: "https://www.primevideo.com/detail/0ABC/" }]);
  });
});

describe("Prime Video channels", () => {
  it("keeps add-on links (e.g. HBO Max bought through Prime) as Prime links", () => {
    const show = {
      streamingOptions: {
        es: [{ service: { id: "prime", name: "Prime Video" }, type: "addon", addon: { id: "hbomaxes", name: "HBO Max" }, link: "https://app.primevideo.com/detail?gti=amzn1.dv.gti.x" }],
      },
    };
    expect(parseStreamingAvailability(show, "ES")).toEqual([
      { service: "prime", name: "Prime Video", url: "https://app.primevideo.com/detail?gti=amzn1.dv.gti.x" },
    ]);
  });
});
