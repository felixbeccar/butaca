import { describe, expect, it } from "vitest";
import { linkCandidates } from "./link-candidates";

describe("linkCandidates", () => {
  it("expands a Netflix link into the formats the TV app may accept", () => {
    const c = linkCandidates("netflix", "https://www.netflix.com/title/80057281");
    expect(c[0]).toBe("https://www.netflix.com/watch/80057281");
    expect(c).toContain("nflx://www.netflix.com/title/80057281");
    expect(new Set(c).size).toBe(c.length);
  });

  it("extracts ASIN and gti from Prime links", () => {
    const asin = linkCandidates("prime", "https://www.primevideo.com/detail/0KRGHGZCHKS920ZQGY5LBRF7MA/ref=atv_dp");
    expect(asin[0]).toBe("https://www.primevideo.com/detail/0KRGHGZCHKS920ZQGY5LBRF7MA/ref=atv_dp");
    expect(asin).toContain("https://app.primevideo.com/detail?asin=0KRGHGZCHKS920ZQGY5LBRF7MA");
    const gti = linkCandidates("prime", "https://app.primevideo.com/detail?gti=amzn1.dv.gti.abc");
    expect(gti).toContain("https://watch.amazon.com/detail?gti=amzn1.dv.gti.abc");
  });

  it("keeps other links as they are", () => {
    expect(linkCandidates("apple", "https://tv.apple.com/es/show/x/umc.cmc.1")).toEqual(["https://tv.apple.com/es/show/x/umc.cmc.1"]);
    expect(linkCandidates("netflix", null)).toEqual([]);
  });
});

describe("linkCandidates: Movistar", () => {
  it("tries several Movistar formats built from the id", () => {
    const c = linkCandidates("movistar", "http://wl.movistarplus.es/ficha/?id=4384700");
    expect(c).toContain("https://ver.movistarplus.es/ficha?id=4384700");
    expect(c).toContain("movistarplus://ficha?id=4384700");
    expect(c[c.length - 1]).toBe("http://wl.movistarplus.es/ficha/?id=4384700");
  });
});
