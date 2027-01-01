"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import React from "react";
import {
  Ban,
  ChevronRight,
  Eye,
  MessageSquare,
  PhoneCall,
  UserCheck,
} from "lucide-react";

import {
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import type { StaffRow } from "@/lib/types/leads";
import type { LeadListItem } from "../types";
import { STAGE_LABELS, nextStage, whatsappLink } from "../utils";
import { dialDigits } from "@/lib/data/leads/leads";
import type { LeadRowActions } from "./leads-columns";
import { UI_TEXT } from "@/design-tokens";

/**
 * Slot components that let the same menu body render inside either a
 * `DropdownMenuContent` (the row's "⋯" button) or a `ContextMenuContent`
 * (right-click on the row), so both menus always offer the same actions.
 */
export interface MenuSlots {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  MenuItem: React.ElementType<any>;
  MenuSeparator: React.ElementType<any>;
  MenuLabel: React.ElementType<any>;
  MenuSub: React.ElementType<any>;
  MenuSubTrigger: React.ElementType<any>;
  MenuSubContent: React.ElementType<any>;
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

/** `ContextMenuLabel` needs a Group parent, so use a plain div styled the same. */
function ContextMenuPlainLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${UI_TEXT.labelMuted} px-1.5 py-1`}>
      {children}
    </div>
  );
}

export const DROPDOWN_SLOTS: MenuSlots = {
  MenuItem: DropdownMenuItem,
  MenuSeparator: DropdownMenuSeparator,
  MenuLabel: DropdownMenuLabel,
  MenuSub: DropdownMenuSub,
  MenuSubTrigger: DropdownMenuSubTrigger,
  MenuSubContent: DropdownMenuSubContent,
};

export const CONTEXT_MENU_SLOTS: MenuSlots = {
  MenuItem: ContextMenuItem,
  MenuSeparator: ContextMenuSeparator,
  MenuLabel: ContextMenuPlainLabel,
  MenuSub: ContextMenuSub,
  MenuSubTrigger: ContextMenuSubTrigger,
  MenuSubContent: ContextMenuSubContent,
};

interface LeadActionMenuItemsProps {
  lead: LeadListItem;
  actions: LeadRowActions;
  staffOptions: StaffRow[];
  slots: MenuSlots;
}

export function LeadActionMenuItems({
  lead,
  actions,
  staffOptions,
  slots,
}: LeadActionMenuItemsProps) {
  const {
    MenuItem,
    MenuSeparator,
    MenuLabel,
    MenuSub,
    MenuSubTrigger,
    MenuSubContent,
  } = slots;
  const advance = nextStage(lead.stage);
  const t = useTranslations("leads.menu");
  const tList = useTranslations("leads.list");
  const label = useDataLabel();

  return (
    <>
      <MenuLabel>{lead.reference}</MenuLabel>
      <MenuItem onClick={() => actions.onOpen(lead)}>
        <Eye /> {t("open")}
      </MenuItem>
      <MenuItem onClick={() => actions.onLogContact(lead)}>
        <MessageSquare /> {t("logContact")}
      </MenuItem>

      {/* No number yet (Messenger/Instagram lead): nothing to call or open on WhatsApp. */}
      {lead.mobileRaw && (
        <>
          <MenuSeparator />
          <MenuItem render={<a href={`tel:+${dialDigits(lead.mobileRaw)}`} />}>
            <PhoneCall /> {t("call")} <bdi dir="ltr">{lead.mobile}</bdi>
          </MenuItem>
          <MenuItem
            render={
              <a
                href={whatsappLink(lead.mobileRaw)}
                target="_blank"
                rel="noreferrer noopener"
              />
            }
          >
            <MessageSquare /> {t("whatsapp")}
          </MenuItem>
        </>
      )}

      <MenuSeparator />
      {advance && (
        <MenuItem onClick={() => actions.onChangeStage(lead, advance)}>
          <ChevronRight className="rtl:rotate-180" /> {t("advance", { stage: label(STAGE_LABELS[advance]) })}
        </MenuItem>
      )}
      <MenuSub>
        <MenuSubTrigger>
          <UserCheck /> {tList("reassign")}
        </MenuSubTrigger>
        <MenuSubContent>
          {staffOptions.map((staff) => (
            <MenuItem
              key={staff.id}
              disabled={staff.id === lead.assignedToId}
              onClick={() => actions.onAssign(lead, staff.id)}
            >
              {staff.name}
            </MenuItem>
          ))}
        </MenuSubContent>
      </MenuSub>

      {!lead.isClosed && (
        <>
          <MenuSeparator />
          <MenuItem variant="destructive" onClick={() => actions.onMarkLost(lead)}>
            <Ban /> {t("markLost")}
          </MenuItem>
        </>
      )}
    </>
  );
}
