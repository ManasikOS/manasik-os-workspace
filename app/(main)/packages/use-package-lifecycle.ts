"use client";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { startTransition, useRef, useState } from "react";

import { runWithLoadingToast } from "@/components/ui/toast";

import {
  archivePackageAction,
  duplicatePackageAction,
  publishExistingPackageAction,
  reopenPackageAction,
  restorePackageAction,
  setPackageFeaturedAction,
  unpublishPackageAction,
} from "./actions";
import type { PendingPackageAction } from "./components/confirm-package-action-dialog";
import { canForceArchivePackageAction } from "./force-archive-access";

/**
 * The minimal shape every lifecycle action needs — deliberately narrower
 * than `PackageListItem` (the list's own row type) or `PackageRow` (the
 * detail page's full row) so this hook works from either screen without
 * depending on either one specifically. `PackageListItem` already satisfies
 * this shape directly; the detail page builds one from its `PackageRow` +
 * `PackageUsageSummary` props.
 */
export interface PackageLifecycleTarget {
  id: string;
  title: string;
  code: string;
  status: string;
  featured: boolean;
  archived: boolean;
  groupCount: number;
  liveGroupCount: number;
}

/**
 * Every package lifecycle mutation (publish, unpublish, reopen, feature,
 * archive — with the force-archive-with-a-reason follow-up, restore,
 * duplicate, delete) in one place, shared by the list, its row/context
 * menus, and the detail page — previously each screen re-implemented its
 * own version of this, and the detail page was missing Archive, Restore
 * and Delete entirely (finding E5 in
 * docs/modules/packages-production-readiness-plan.md). Every destructive or
 * customer-visible action still goes through a confirm dialog
 * (`PackageLifecycleDialogs`) — this hook
 * only decides when to open one and what to do once confirmed.
 *
 * Callers render `<PackageLifecycleDialogs>` once with this hook's return value,
 * and pass `actions` to whatever row/menu component needs the handlers.
 */
export function usePackageLifecycle() {
  const router = useRouter();
  // Keys of the actions still running, so a double click cannot submit one twice (e.g. two duplicates).
  const inFlight = useRef(new Set<string>());
  const [pending, setPending] = useState<PendingPackageAction | null>(null);
  // Deleting is its own dialog (type the code, say why, see what it touches): delete-package-dialog.tsx.
  const [deleteTarget, setDeleteTarget] = useState<PackageLifecycleTarget | null>(null);
  const [forceArchiveTarget, setForceArchiveTarget] = useState<{
    pkg: PackageLifecycleTarget;
    liveGroupCount: number;
    canForce: boolean;
  } | null>(null);

  /** Every action revalidates on success; only a stale refusal needs a refresh from here. */
  const run = <R extends { ok: boolean; error?: string; code?: string }>(
    key: string,
    task: () => Promise<R>,
    text: { loading: string; success: string; error: string },
    /** A refusal the caller deals with itself, instead of an error toast. */
    handled?: { when: (result: R) => boolean; then: (result: R) => Promise<void> },
  ) => {
    if (inFlight.current.has(key)) return;
    inFlight.current.add(key);
    startTransition(async () => {
      try {
        const res = await runWithLoadingToast(task, {
          loadingTitle: text.loading,
          successTitle: text.success,
          errorTitle: text.error,
          shouldDismissSilently: handled?.when,
          getFailureMessage: (result) => (result.ok ? undefined : result.error),
        });
        if (!res || res.ok) return;
        if (handled?.when(res)) await handled.then(res);
        else if (res.code === "STALE") router.refresh();
      } finally {
        inFlight.current.delete(key);
      }
    });
  };

  const archive = (pkg: PackageLifecycleTarget, options?: { force: boolean; reason: string }) =>
    run(
      `archive:${pkg.id}`,
      () => archivePackageAction(pkg.id, options),
      { loading: "Archiving package…", success: "Package archived", error: "Could not archive package" },
      // Live departure groups: offer the ADMIN-only force-archive instead. The server enforces the role again.
      options
        ? undefined
        : {
            when: (result) => !result.ok && result.code === "LIVE_GROUPS",
            then: async (result) => {
              if (result.ok || result.code !== "LIVE_GROUPS") return;
              const canForce = await canForceArchivePackageAction().catch(() => false);
              setForceArchiveTarget({ pkg, liveGroupCount: result.liveGroupCount, canForce });
            },
          },
    );

  const confirmPending = ({ type, pkg }: PendingPackageAction) => {
    if (type === "ARCHIVE") archive(pkg);
    else
      run(`unpublish:${pkg.id}`, () => unpublishPackageAction(pkg.id), {
        loading: "Unpublishing package…",
        success: "Package unpublished",
        error: "Could not unpublish package",
      });
  };

  const forceArchive = (reason: string) => {
    if (forceArchiveTarget) archive(forceArchiveTarget.pkg, { force: true, reason });
  };

  const actions = {
    onPublish: (pkg: PackageLifecycleTarget) =>
      run(`publish:${pkg.id}`, () => publishExistingPackageAction(pkg.id), {
        loading: "Publishing package…",
        success: "Package published",
        error: "Could not publish package",
      }),
    onUnpublish: (pkg: PackageLifecycleTarget) => setPending({ type: "UNPUBLISH", pkg }),
    onReopen: (pkg: PackageLifecycleTarget) =>
      run(`reopen:${pkg.id}`, () => reopenPackageAction(pkg.id), {
        loading: "Reopening package for sale…",
        success: "Package reopened for sale",
        error: "Could not reopen package",
      }),
    onToggleFeatured: (pkg: PackageLifecycleTarget) =>
      run(`feature:${pkg.id}`, () => setPackageFeaturedAction(pkg.id, !pkg.featured), {
        loading: pkg.featured ? "Removing from featured…" : "Marking as featured…",
        success: pkg.featured ? "Removed from featured" : "Marked as featured",
        error: "Could not update package",
      }),
    onDuplicate: (pkg: PackageLifecycleTarget) =>
      run(`duplicate:${pkg.id}`, () => duplicatePackageAction(pkg.id), {
        loading: "Duplicating package…",
        success: "Package duplicated",
        error: "Could not duplicate package",
      }),
    onArchive: (pkg: PackageLifecycleTarget) => setPending({ type: "ARCHIVE", pkg }),
    onRestore: (pkg: PackageLifecycleTarget) =>
      run(`restore:${pkg.id}`, () => restorePackageAction(pkg.id), {
        loading: "Restoring package…",
        success: "Package restored",
        error: "Could not restore package",
      }),
    onDelete: (pkg: PackageLifecycleTarget) => setDeleteTarget(pkg),
  };

  return {
    actions,
    pending,
    closePending: () => setPending(null),
    deleteTarget,
    closeDelete: () => setDeleteTarget(null),
    confirmPending,
    forceArchiveTarget,
    closeForceArchive: () => setForceArchiveTarget(null),
    forceArchive,
  };
}
