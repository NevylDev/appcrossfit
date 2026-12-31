import { existsSync, readFileSync, statSync } from "fs";
import { resolve } from "path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildRootMetadata,
  buildSiteMetadata,
  CANONICAL_SITE_URL,
  getSiteUrl,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
  SITE_DESCRIPTIONS,
  SITE_TITLES,
} from "./site";

const ORIGINAL_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

afterEach(() => {
  if (ORIGINAL_SITE_URL === undefined) {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  } else {
    process.env.NEXT_PUBLIC_SITE_URL = ORIGINAL_SITE_URL;
  }
});

describe("getSiteUrl", () => {
  it("falls back to canonical production domain when env var is missing", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(getSiteUrl()).toBe("https://app.athron.mx");
    expect(getSiteUrl()).toBe(CANONICAL_SITE_URL);
  });

  it("normalizes NEXT_PUBLIC_SITE_URL removing trailing slashes and paths", () => {
    process.env.NEXT_PUBLIC_SITE_URL = " https://staging.athron.mx/es/login/ ";
    expect(getSiteUrl()).toBe("https://staging.athron.mx");
  });

  it("adds https protocol when omitted", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "app.athron.mx";
    expect(getSiteUrl()).toBe("https://app.athron.mx");
  });

  it("falls back safely when NEXT_PUBLIC_SITE_URL is invalid", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "://not-a-valid-url";
    expect(getSiteUrl()).toBe(CANONICAL_SITE_URL);
  });
});

describe("buildSiteMetadata", () => {
  it("keeps titles and descriptions concise for WhatsApp previews without jargon", () => {
    for (const locale of ["es", "en"] as const) {
      const title = SITE_TITLES[locale];
      const description = SITE_DESCRIPTIONS[locale];

      expect(title.length).toBeLessThanOrEqual(50);
      expect(description.length).toBeLessThanOrEqual(120);
      expect(description.toLowerCase()).not.toContain("athron");
      expect(description.toLowerCase()).not.toContain("saas");
      expect(description.toLowerCase()).not.toContain("multi-tenant");
    }

    expect(SITE_DESCRIPTIONS.es).toMatch(/CrossFit/i);
    expect(SITE_DESCRIPTIONS.es).toMatch(/entrenamiento funcional/i);
    expect(SITE_DESCRIPTIONS.es).toMatch(/reservas en tiempo real/i);
    expect(SITE_DESCRIPTIONS.es).toMatch(/membresías/i);
    expect(SITE_DESCRIPTIONS.es).toMatch(/WODs/);
    expect(SITE_DESCRIPTIONS.es).toMatch(/rankings/i);
    expect(SITE_DESCRIPTIONS.es).toMatch(/seguimiento de atletas/i);

    expect(SITE_DESCRIPTIONS.en).toMatch(/CrossFit/i);
    expect(SITE_DESCRIPTIONS.en).toMatch(/functional training/i);
    expect(SITE_DESCRIPTIONS.en).toMatch(/real-time bookings/i);
    expect(SITE_DESCRIPTIONS.en).toMatch(/memberships/i);
    expect(SITE_DESCRIPTIONS.en).toMatch(/WODs/);
    expect(SITE_DESCRIPTIONS.en).toMatch(/rankings/i);
    expect(SITE_DESCRIPTIONS.en).toMatch(/athlete tracking/i);
  });

  it("generates absolute HTTPS Open Graph, Twitter Card, and alternates URLs for es", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    const meta = buildSiteMetadata("es");
    const expectedImage = `https://app.athron.mx${OG_IMAGE_PATH}`;

    expect(meta.metadataBase?.toString()).toBe("https://app.athron.mx/");
    expect(meta.alternates?.canonical).toBe("https://app.athron.mx/es/login");
    expect(meta.alternates?.languages).toEqual({
      es: "https://app.athron.mx/es/login",
      en: "https://app.athron.mx/en/login",
      "x-default": "https://app.athron.mx/es/login",
    });

    expect(meta.openGraph?.locale).toBe("es_MX");
    expect(meta.openGraph?.alternateLocale).toEqual(["en_US"]);
    expect(meta.openGraph?.url).toBe("https://app.athron.mx/es/login");
    expect(meta.openGraph?.title).toBe(SITE_TITLES.es);
    expect(meta.openGraph?.description).toBe(SITE_DESCRIPTIONS.es);

    const ogImages = Array.isArray(meta.openGraph?.images)
      ? meta.openGraph.images
      : [];
    expect(ogImages).toHaveLength(1);
    expect(ogImages[0]).toMatchObject({
      url: expectedImage,
      secureUrl: expectedImage,
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      type: "image/jpeg",
    });

    const twitter = meta.twitter as {
      card?: string;
      title?: string;
      description?: string;
      images?: Array<{ url: string; width?: number; height?: number }>;
    };
    expect(twitter.card).toBe("summary_large_image");
    expect(twitter.title).toBe(SITE_TITLES.es);
    expect(twitter.description).toBe(SITE_DESCRIPTIONS.es);
    expect(twitter.images?.[0]).toMatchObject({
      url: expectedImage,
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
    });
  });

  it("generates English metadata cleanly with swapped locales", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    const meta = buildSiteMetadata("en");

    expect(meta.openGraph?.locale).toBe("en_US");
    expect(meta.openGraph?.alternateLocale).toEqual(["es_MX"]);
    expect(meta.openGraph?.url).toBe("https://app.athron.mx/en/login");
    expect(meta.openGraph?.title).toBe(SITE_TITLES.en);
    expect(meta.openGraph?.description).toBe(SITE_DESCRIPTIONS.en);
    expect(meta.alternates?.canonical).toBe("https://app.athron.mx/en/login");
  });

  it("omits og:image:secure_url when running on plain HTTP", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    const meta = buildSiteMetadata("es");
    const ogImages = Array.isArray(meta.openGraph?.images)
      ? meta.openGraph.images
      : [];
    const first = ogImages[0] as Record<string, unknown>;
    expect(first.url).toBe("http://localhost:3000/og-athron.jpg");
    expect(first.secureUrl).toBeUndefined();
  });

  it("exposes root fallback metadata without title.template to prevent duplicate brand suffixes", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    const rootMeta = buildRootMetadata();
    expect(rootMeta.title).toBe(SITE_TITLES.es);
    expect(rootMeta.metadataBase?.toString()).toBe("https://app.athron.mx/");
    expect(rootMeta.openGraph?.title).toBe(SITE_TITLES.es);
  });
});

describe("public OG asset and manifest", () => {
  it("ships a WhatsApp-compliant public/og-athron.jpg (< 300 KB)", () => {
    const ogPath = resolve(process.cwd(), "public", "og-athron.jpg");
    expect(existsSync(ogPath)).toBe(true);

    const sizeBytes = statSync(ogPath).size;
    expect(sizeBytes).toBeGreaterThan(0);
    expect(sizeBytes).toBeLessThan(300 * 1024);

    const header = readFileSync(ogPath).subarray(0, 2);
    expect(header[0]).toBe(0xff);
    expect(header[1]).toBe(0xd8);
  });

  it("keeps public/manifest.json brand-consistent without SaaS jargon", () => {
    const manifestPath = resolve(process.cwd(), "public", "manifest.json");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      name: string;
      short_name: string;
      description: string;
    };

    expect(manifest.name).toBe("ATHRON");
    expect(manifest.short_name).toBe("ATHRON");
    expect(manifest.description.toLowerCase()).not.toContain("saas");
    expect(manifest.description.toLowerCase()).not.toContain("multi-tenant");
  });
});
