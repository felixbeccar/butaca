import { describe, expect, it } from "vitest";
import { isRecentArrival } from "./arrival-window";

const DAY = 86_400_000;
describe("isRecentArrival", () => {
  const now = 100 * DAY;
  it("is true when it arrived after we added it, within two weeks", () => {
    expect(isRecentArrival(new Date(now - 2 * DAY), now - 10 * DAY, now)).toBe(true);
  });
  it("ignores titles that were already available when added, or arrived long ago", () => {
    expect(isRecentArrival(new Date(now - 10 * DAY), now - 2 * DAY, now)).toBe(false);
    expect(isRecentArrival(new Date(now - 20 * DAY), now - 30 * DAY, now)).toBe(false);
    expect(isRecentArrival(null, now - 30 * DAY, now)).toBe(false);
  });
});
