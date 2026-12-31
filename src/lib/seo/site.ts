import type { Metadata } from "next";
import { APP_CONFIG } from "@/lib/config/app-config";

export type SiteLocale = "es" | "en";

/** Dominio canónico de producción. Override con NEXT_PUBLIC_SITE_URL. */
export const CANONICAL_SITE_URL = "https://app.athron.mx";

export const OG_IMAGE_PATH = "/og-athron.jpg";
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_IMAGE_ALT = "ATHRON — Train. Track. Progress.";

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) {
    return CANONICAL_SITE_URL;
  }

  const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    return new URL(normalized).origin;
  } catch {
    return CANONICAL_SITE_URL;
  }
}

export const SITE_TITLES: Record<SiteLocale, string> = {
  es: `${APP_CONFIG.BRAND_NAME} — Gestión Integral de Boxes`,
  en: `${APP_CONFIG.BRAND_NAME} — All-in-One Box Management`,
};

export const SITE_DESCRIPTIONS: Record<SiteLocale, string> = {
  es: "CrossFit y entrenamiento funcional: reservas en tiempo real, membresías, WODs, rankings y seguimiento de atletas.",
  en: "CrossFit & functional training: real-time bookings, memberships, WODs, rankings, and athlete tracking.",
};

const SITE_KEYWORDS: Record<SiteLocale, string[]> = {
  es: [
    "ATHRON",
    "CrossFit",
    "entrenamiento funcional",
    "gestión de boxes",
    "reservas en tiempo real",
    "membresías",
    "WODs",
    "rankings",
    "seguimiento de atletas",
  ],
  en: [
    "ATHRON",
    "CrossFit",
    "functional training",
    "box management",
    "real-time bookings",
    "memberships",
    "WODs",
    "rankings",
    "athlete tracking",
  ],
};

export function buildSiteMetadata(locale: SiteLocale = "es"): Metadata {
  const siteUrl = getSiteUrl();
  const title = SITE_TITLES[locale];
  const description = SITE_DESCRIPTIONS[locale];
  const canonicalUrl = `${siteUrl}/${locale}/login`;
  const ogImageUrl = `${siteUrl}${OG_IMAGE_PATH}`;
  const isHttps = ogImageUrl.startsWith("https://");

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: title,
      template: `%s | ${APP_CONFIG.BRAND_NAME}`,
    },
    description,
    applicationName: APP_CONFIG.BRAND_NAME,
    manifest: "/manifest.json",
    alternates: {
      canonical: canonicalUrl,
      languages: {
        es: `${siteUrl}/es/login`,
        en: `${siteUrl}/en/login`,
        "x-default": `${siteUrl}/es/login`,
      },
    },
    appleWebApp: {
      capable: true,
      title: APP_CONFIG.BRAND_NAME,
      statusBarStyle: "black-translucent",
    },
    icons: {
      icon: [
        { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [
        {
          url: "/icons/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
    },
    other: {
      "apple-mobile-web-app-capable": "yes",
    },
    keywords: SITE_KEYWORDS[locale],
    authors: [{ name: APP_CONFIG.BRAND_NAME }],
    openGraph: {
      type: "website",
      locale: locale === "es" ? "es_MX" : "en_US",
      alternateLocale: locale === "es" ? ["en_US"] : ["es_MX"],
      url: canonicalUrl,
      siteName: APP_CONFIG.BRAND_NAME,
      title,
      description,
      images: [
        {
          url: ogImageUrl,
          ...(isHttps ? { secureUrl: ogImageUrl } : {}),
          width: OG_IMAGE_WIDTH,
          height: OG_IMAGE_HEIGHT,
          alt: OG_IMAGE_ALT,
          type: "image/jpeg",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [
        {
          url: ogImageUrl,
          width: OG_IMAGE_WIDTH,
          height: OG_IMAGE_HEIGHT,
          alt: OG_IMAGE_ALT,
        },
      ],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

/**
 * Fallback del layout raíz sin `title.template` para evitar que Next.js
 * aplique `%s | ATHRON` sobre el `title.default` de `src/app/[locale]/layout.tsx`.
 */
export function buildRootMetadata(): Metadata {
  return {
    ...buildSiteMetadata("es"),
    title: SITE_TITLES.es,
  };
}
