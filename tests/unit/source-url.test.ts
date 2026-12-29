import { describe, expect, it } from "vitest";
import { sourceUrl } from "@/components/student/labels";

describe("sourceUrl", () => {
  it("opens the student's own profile when the handle is known", () => {
    expect(sourceUrl("github", "octocat")).toBe("https://github.com/octocat");
    expect(sourceUrl("leetcode", "rahul_demo")).toBe("https://leetcode.com/u/rahul_demo/");
    expect(sourceUrl("codeforces", "tourist")).toBe("https://codeforces.com/profile/tourist");
    expect(sourceUrl("credly", "a.b")).toBe("https://www.credly.com/users/a.b");
  });
  it("opens the site when nothing is connected", () => {
    expect(sourceUrl("github")).toBe("https://github.com");
    expect(sourceUrl("leetcode", null)).toBe("https://leetcode.com");
  });
  it("never puts the LinkedIn handle (an email) in the address", () => {
    expect(sourceUrl("linkedin", "student@example.com")).toBe("https://www.linkedin.com/in/me/");
  });
  it("has no link for resume and uploads", () => {
    expect(sourceUrl("resume")).toBeNull();
    expect(sourceUrl("manual")).toBeNull();
  });
});
