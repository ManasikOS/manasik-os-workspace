"use client";

import PackageLoadError from "./components/package-load-error";

export default function PackagesError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <PackageLoadError
      {...props}
      title="Could not load the packages catalogue"
      fallback="Something went wrong while fetching the packages list."
    />
  );
}
