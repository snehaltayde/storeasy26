"use client";

import Image from "next/image";
import { imageSrcPath, isLibraryMedia, isOptimizable, shopifyLoader } from "@/lib/image-src";

// The one way the app uses next/image (P1-IMAGES). Same props as next/image.
// A library photo (/api/media/<id>) and any non-Shopify external URL (e.g. R2
// or founder-hosted assets) are sent unoptimized so Next's optimizer never
// returns 400 on unallowlisted hosts. A Shopify CDN photo is resized by
// Shopify's own CDN (?width=N) through shopifyLoader, never through /_next/image.
// test:images fails if any other file imports next/image.
export default function StoreImage({ unoptimized, ...props }) {
  const path = imageSrcPath(props.src).trim();
  const isExternal = /^https?:\/\//i.test(path);
  const shopify = !unoptimized && isOptimizable(props.src);
  const off = Boolean(unoptimized) || isLibraryMedia(props.src) || (isExternal && !shopify);
  return <Image {...props} unoptimized={off} loader={shopify ? shopifyLoader : undefined} />;
}
