"use client";


import type { usePackageLifecycle } from "../use-package-lifecycle";
import ConfirmPackageActionDialog from "./confirm-package-action-dialog";
import { lazyDialog } from "@/lib/lazy-dialog";

const loadDeletePackageDialog = () =>
  import("./delete-package-dialog");
const DeletePackageDialog = lazyDialog(loadDeletePackageDialog);
const loadForceArchivePackageDialog = () =>
  import("./force-archive-package-dialog");
const ForceArchivePackageDialog = lazyDialog(loadForceArchivePackageDialog);

/** The dialogs behind `usePackageLifecycle()`. Each is mounted only while open, so what was typed never outlives it. */
export default function PackageLifecycleDialogs({
  lifecycle,
  onDeleted,
}: {
  lifecycle: ReturnType<typeof usePackageLifecycle>;
  onDeleted?: () => void;
}) {
  const { deleteTarget, forceArchiveTarget } = lifecycle;

  return (
    <>
      <ConfirmPackageActionDialog
        pending={lifecycle.pending}
        onClose={lifecycle.closePending}
        onConfirmed={lifecycle.confirmPending}
      />
      {deleteTarget && (
        <DeletePackageDialog
          key={deleteTarget.id}
          pkg={deleteTarget}
          onClose={lifecycle.closeDelete}
          onDeleted={() => {
            lifecycle.closeDelete();
            onDeleted?.();
          }}
        />
      )}
      {forceArchiveTarget && (
        <ForceArchivePackageDialog
          key={forceArchiveTarget.pkg.id}
          {...forceArchiveTarget}
          onClose={lifecycle.closeForceArchive}
          onConfirm={lifecycle.forceArchive}
        />
      )}
    </>
  );
}
