import { describe, expect, it } from "vitest";
import {
  cookieRecordsToHeader,
  parseDiaBridgeOutput,
} from "../src/lib/cookies/diaBridge.js";

describe("Dia bridge JSON parsing", () => {
  it("parses bridge cookie records and converts them to a Cookie header", () => {
    const records = parseDiaBridgeOutput(
      JSON.stringify([
        {
          domain: ".instagram.com",
          name: "csrftoken",
          value: "fake-csrf",
          path: "/",
          expires: null,
          isSecure: true,
          isHTTPOnly: false,
        },
        {
          domain: ".instagram.com",
          name: "ds_user_id",
          value: "12345",
          path: "/",
          expires: null,
          isSecure: true,
          isHTTPOnly: false,
        },
      ]),
    );

    expect(records).toHaveLength(2);
    expect(cookieRecordsToHeader(records)).toBe(
      "csrftoken=fake-csrf; ds_user_id=12345",
    );
  });

  it("rejects malformed bridge output", () => {
    expect(() =>
      parseDiaBridgeOutput(JSON.stringify([{ name: "csrftoken" }])),
    ).toThrow("Dia bridge returned invalid cookie JSON");
  });

  it("keeps one deterministic Instagram-applicable cookie per Dia record name", () => {
    const header = cookieRecordsToHeader([
      {
        domain: ".instagram.com",
        name: "sessionid",
        value: "old-session",
        path: "/",
        expires: 4_102_444_800,
      },
      {
        domain: ".instagram.com",
        name: "sessionid",
        value: "new-session",
        path: "/",
        expires: 4_102_444_801,
      },
      {
        domain: ".instagram.com",
        name: "ds_user_id",
        value: "parent-domain-user",
        path: "/",
        expires: 4_102_444_800,
      },
      {
        domain: "www.instagram.com",
        name: "ds_user_id",
        value: "host-user",
        path: "/",
        expires: 4_102_444_800,
      },
      {
        domain: ".example.com",
        name: "csrftoken",
        value: "wrong-domain",
        path: "/",
      },
      {
        domain: ".instagram.com",
        name: "csrftoken",
        value: "wrong-path",
        path: "/accounts/",
      },
      {
        domain: ".instagram.com",
        name: "csrftoken",
        value: "fresh-csrf",
        path: "/",
      },
      {
        domain: ".instagram.com",
        name: "mid",
        value: "expired-mid",
        path: "/",
        expires: 1,
      },
      {
        domain: ".instagram.com",
        name: "mid",
        value: "fresh-mid",
        path: "/",
        expires: null,
      },
    ]);

    expect(header).toBe(
      "sessionid=new-session; ds_user_id=host-user; csrftoken=fresh-csrf; mid=fresh-mid",
    );
    expect(header.match(/sessionid=/g)).toHaveLength(1);
    expect(header.match(/ds_user_id=/g)).toHaveLength(1);
  });
});
