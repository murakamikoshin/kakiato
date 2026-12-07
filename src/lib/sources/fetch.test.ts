import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { isPrivateAddress } = await import("./fetch");

describe("読みに行かないアドレス", () => {
  it("社内ネットワークとこのサーバー自身", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1", "0.0.0.0"]) expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "133.11.0.1", "2001:4860:4860::8888"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });
});
