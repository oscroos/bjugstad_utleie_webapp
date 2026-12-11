import { describe, expect, it, vi } from "vitest";

// Accepting the terms (POST /api/onboarding) is the user's own act: an
// administrator who is acting as the user ("opptre som bruker") cannot do it.

const mocks = vi.hoisted(() => ({ auth: vi.fn(), updateUser: vi.fn() }));

vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { update: mocks.updateUser } } }));

import { POST } from "@/app/api/onboarding/route";
import { LATEST_TERMS_VERSION } from "@/lib/constants";

function accept() {
  return POST(
    new Request("http://localhost:3000/api/onboarding", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ acceptedTermsVersion: LATEST_TERMS_VERSION }),
    }),
  );
}

describe("POST /api/onboarding", () => {
  it("records that the signed-in user accepted the terms", async () => {
    mocks.auth.mockResolvedValue({ user: { id: "u-nina", role: "customer" } });

    const response = await accept();

    expect(response.status).toBe(200);
    expect(mocks.updateUser).toHaveBeenCalledTimes(1);
    expect(mocks.updateUser.mock.calls[0][0]).toMatchObject({
      where: { id: "u-nina" },
      data: { acceptedTerms: true, acceptedTermsVersion: LATEST_TERMS_VERSION },
    });
  });

  it("refuses an administrator who is acting as the user, and changes nothing", async () => {
    mocks.auth.mockResolvedValue({
      user: { id: "u-nina", role: "customer" },
      impersonation: { adminId: "u-kari", adminName: "Kari Admin", startedAt: "", expiresAt: "" },
    });

    const response = await accept();

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "acting_as_user" });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("refuses when nobody is signed in", async () => {
    mocks.auth.mockResolvedValue(null);

    const response = await accept();

    expect(response.status).toBe(401);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});
