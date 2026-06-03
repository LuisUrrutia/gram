import { describe, expect, it } from "vitest";
import {
  buildBootstrapAsyncParams,
  compressBitmap,
  parseBootstrapAsyncParams,
  parseResourceIndexes,
} from "../src/lib/bootstrap/asyncParams.js";

describe("bootstrap async params parser", () => {
  it("compresses indexes with Meta BitMap run-length encoding", () => {
    expect(compressBitmap([])).toBe("");
    expect(compressBitmap([0])).toBe("M");
    expect(compressBitmap([3, 10, 5, 3])).toBe("fAw");
  });

  it("parses colon-prefixed resource index lists", () => {
    expect(parseResourceIndexes(":3,10,5,3")).toEqual([3, 10, 5]);
  });

  it("parses realistic data-sjs bootstrap JSON and builds async params", () => {
    const html = [
      '<html><head><script type="application/json" data-sjs>',
      JSON.stringify({
        require: [
          [
            "ScheduledServerJS",
            "handle",
            null,
            [
              {
                __bbox: {
                  define: [
                    ["SiteData", [], {}, 317],
                    ["CurrentUserInitialData", [], {}, 270],
                    ["NoIndex", [], {}, -1],
                  ],
                },
              },
            ],
          ],
        ],
      }),
      "</script>",
      '<script type="application/json" data-sjs>',
      JSON.stringify({
        require: [
          [
            "Bootloader",
            "handlePayload",
            null,
            [
              {
                rsrcMap: {
                  hashA: { type: "css", c: 1, p: ":3,10,5" },
                  hashB: { type: "js", c: 0, p: ":7,9" },
                },
                indexUpgrades: {
                  __hsdp: ":145,1178",
                  __hblp: ":8,13",
                  __sjsp: ":21",
                },
              },
            ],
          ],
        ],
      }),
      "</script></head></html>",
    ].join("");

    const document = parseBootstrapAsyncParams(html);

    expect(document).toEqual({
      moduleDefinitions: [
        {
          source: "ScheduledServerJS",
          moduleName: "SiteData",
          moduleIndex: 317,
        },
        {
          source: "ScheduledServerJS",
          moduleName: "CurrentUserInitialData",
          moduleIndex: 270,
        },
        {
          source: "ScheduledServerJS",
          moduleName: "NoIndex",
          moduleIndex: -1,
        },
      ],
      bootloaderPayloads: [
        {
          source: "Bootloader.handlePayload",
          resources: [
            {
              id: "hashA",
              type: "css",
              c: true,
              p: [3, 10, 5],
            },
            {
              id: "hashB",
              type: "js",
              c: false,
              p: [7, 9],
            },
          ],
          indexUpgrades: {
            __hsdp: [145, 1178],
            __hblp: [8, 13],
            __sjsp: [21],
          },
        },
      ],
    });

    expect(buildBootstrapAsyncParams(document)).toEqual({
      __dyn: "04ewKw",
      __csr: "fAw",
      __hsdp: "0960428",
      __hblp: "298",
      __sjsp: "1m",
    });
  });
});
