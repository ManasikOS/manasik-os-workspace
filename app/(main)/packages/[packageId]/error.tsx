"use client";

import PackageLoadError from "../components/package-load-error";

export default function PackageDetailError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <PackageLoadError
      {...props}
      title="Could not load this package"
      fallback="Something went wrong while fetching this package."
    />
  );
}
