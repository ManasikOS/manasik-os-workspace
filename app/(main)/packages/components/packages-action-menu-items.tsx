"use client";

import React from "react";
import { Archive, ArchiveRestore, Copy, Eye, Pencil, PlusCircle, Send, Star, Trash2 } from "lucide-react";

import { ContextMenuItem, ContextMenuSeparator } from "@/components/ui/context-menu";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import type { PackageCapabilities } from "@/lib/access/packages-access";

import type { PackageLifecycleTarget } from "../use-package-lifecycle";
import { UI_TEXT } from "@/design-tokens";

/**
 * Slot components that let the same menu body render inside either a
 * `DropdownMenuContent` or a `ContextMenuContent`.
 *
 * The types are intentionally wide (`React.ElementType`) because the real
 * components accept many more props than what we use here.
 */
export interface MenuSlots {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  MenuItem: React.ElementType<any>;
  MenuSeparator: React.ElementType<any>;
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

export const CONTEXT_MENU_SLOTS: MenuSlots = { MenuItem: ContextMenuItem, MenuSeparator: ContextMenuSeparator };
export const DROPDOWN_MENU_SLOTS: MenuSlots = { MenuItem: DropdownMenuItem, MenuSeparator: DropdownMenuSeparator };

type Handler<T> = (pkg: T) => void;

interface PackagesActionMenuItemsProps<T> {
  pkg: T;
  can: PackageCapabilities;
  actions: {
    onOpen?: Handler<T>;
    onEdit: Handler<T>;
    onCreateGroup?: Handler<T>;
    onDuplicate: Handler<T>;
    onPublish: Handler<T>;
    onUnpublish: Handler<T>;
    onReopen: Handler<T>;
    onToggleFeatured: Handler<T>;
    onArchive: Handler<T>;
    onRestore: Handler<T>;
    onDelete: Handler<T>;
  };
  slots: MenuSlots;
  /** The detail page has its own Create Departure Group button and is already "open". */
  detail?: boolean;
}

export function PackagesActionMenuItems<T extends PackageLifecycleTarget>({
  pkg,
  can,
  actions,
  slots,
  detail = false,
}: PackagesActionMenuItemsProps<T>) {
  const { MenuItem, MenuSeparator } = slots;
  const deletable = pkg.archived || pkg.status === "Draft";

  const featureItem = can.toggleFeatured && (
    <MenuItem onClick={() => actions.onToggleFeatured(pkg)}>
      <Star /> {pkg.featured ? "Unfeature" : "Feature"}
    </MenuItem>
  );

  return (
    <>
      {!detail && (
        <>
          {/* Plain div — ContextMenuLabel requires a Group parent we can't provide. */}
          <div className={`${UI_TEXT.labelMuted} px-1.5 py-1`}>{pkg.code}</div>
          <MenuItem onClick={() => actions.onOpen?.(pkg)}>
            <Eye /> Open Package
          </MenuItem>
        </>
      )}
      {can.editPackage && (
        <MenuItem onClick={() => actions.onEdit(pkg)}>
          <Pencil className={detail ? "size-3.5" : undefined} /> {detail ? "Edit" : "Edit Details"}
        </MenuItem>
      )}
      {can.duplicatePackage && (
        <MenuItem onClick={() => actions.onDuplicate(pkg)}>
          <Copy /> Duplicate
        </MenuItem>
      )}
      {!detail && can.createGroupFromPackage && pkg.status === "Open for Sale" && (
        <MenuItem onClick={() => actions.onCreateGroup?.(pkg)}>
          <PlusCircle /> Create Departure Group
        </MenuItem>
      )}
      {detail && featureItem}
      {(!detail || can.publishPackage) && <MenuSeparator />}
      {can.publishPackage && pkg.status === "Draft" && (
        <MenuItem onClick={() => actions.onPublish(pkg)}>
          <Send /> Publish
        </MenuItem>
      )}
      {can.publishPackage && pkg.status === "Open for Sale" && (
        <MenuItem onClick={() => actions.onUnpublish(pkg)}>
          <Send /> Unpublish
        </MenuItem>
      )}
      {can.publishPackage && pkg.status === "Sales Closed" && (
        <MenuItem onClick={() => actions.onReopen(pkg)}>
          <Send /> Reopen for Sale
        </MenuItem>
      )}
      {!detail && featureItem}
      {can.archiveOrRestorePackage && (
        <>
          <MenuSeparator />
          {pkg.archived ? (
            <MenuItem onClick={() => actions.onRestore(pkg)}>
              <ArchiveRestore /> Restore
            </MenuItem>
          ) : (
            <MenuItem onClick={() => actions.onArchive(pkg)}>
              <Archive /> Archive
            </MenuItem>
          )}
        </>
      )}
      {can.deletePackage && (
        <MenuItem
          variant="destructive"
          disabled={pkg.groupCount > 0 || !deletable}
          onClick={() => actions.onDelete(pkg)}
        >
          <Trash2 />
          {pkg.groupCount > 0
            ? `Delete (used by ${pkg.groupCount})`
            : deletable
              ? "Delete Package"
              : "Delete (archive it first)"}
        </MenuItem>
      )}
    </>
  );
}
