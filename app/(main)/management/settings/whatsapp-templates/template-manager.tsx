"use client";

import { useState } from "react";

import { ToneBadge } from "@/components/ui/tone-badge";
import type { Tone } from "@/lib/ui/tone";
import { Button } from "@/components/ui/button";
import { DataTableSurface } from "@/components/data-table/data-table-surface";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText, InputGroupTextarea } from "@/components/ui/input-group";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { WhatsAppTemplateRow } from "@/lib/types/whatsapp";

import { SelectDropdown } from "../components/select-dropdown";
import { SectionShell } from "../components/section-shell";
import { SettingsEmptyState } from "../components/settings-group";
import { SettingsTableCell } from "../components/settings-table-cell";
import { createWhatsAppTemplate, deleteWhatsAppTemplate, syncTemplatesFromMeta } from "./actions";
import { UI_DIALOG, UI_STACK, UI_TABLE, UI_TEXT } from "@/design-tokens";

const STATUS_TONE: Record<string, Tone> = {
  APPROVED: "success",
  PENDING: "warning",
  REJECTED: "danger",
  PAUSED: "neutral",
  DISABLED: "neutral",
};

function displayLabel(value: string) {
  const label = value.toLowerCase().replaceAll("_", " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const CATEGORY_OPTIONS = [
  { value: "UTILITY", label: "Utility — order/booking updates" },
  { value: "MARKETING", label: "Marketing — promotions, offers" },
  { value: "AUTHENTICATION", label: "Authentication — one-time codes" },
];

export function TemplateManager({
  templates,
  canEdit,
  connected,
}: {
  templates: WhatsAppTemplateRow[];
  canEdit: boolean;
  connected: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("en");
  const [category, setCategory] = useState<"MARKETING" | "UTILITY" | "AUTHENTICATION">("UTILITY");
  const [headerText, setHeaderText] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [footerText, setFooterText] = useState("");

  async function handleSync() {
    setBusy(true);
    setMessage(null);
    const result = await syncTemplatesFromMeta();
    setMessage(result.ok ? "Synced with Meta." : result.error);
    setBusy(false);
  }

  async function handleCreate() {
    setBusy(true);
    const result = await createWhatsAppTemplate({ name, language, category, headerText, bodyText, footerText });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    setCreateOpen(false);
    setName("");
    setHeaderText("");
    setBodyText("");
    setFooterText("");
    setMessage("Template submitted to Meta for approval.");
  }

  async function handleDelete(t: WhatsAppTemplateRow) {
    setBusy(true);
    const result = await deleteWhatsAppTemplate(t.name, t.language);
    setMessage(result.ok ? "Template deleted." : result.error);
    setBusy(false);
  }

  if (!connected) {
    return (
      <SectionShell section="whatsapp-templates">
        <Card><SettingsEmptyState>Connect WhatsApp in Integrations to manage templates.</SettingsEmptyState></Card>
      </SectionShell>
    );
  }

  return (
    <SectionShell
      section="whatsapp-templates"
      action={<>
          <Button size="sm" variant="outline" disabled={busy} onClick={handleSync}>
            Sync from Meta
          </Button>
          {canEdit && (
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger render={<Button size="sm" variant="default">New template</Button>} />
              <DialogContent className={UI_DIALOG.scrollingLg}>
                <DialogHeader>
                  <DialogTitle>New WhatsApp template</DialogTitle>
                  <DialogDescription>Submitted directly to Meta. Approval usually takes a few minutes to a day.</DialogDescription>
                </DialogHeader>
                <div className={`${UI_DIALOG.scrollBody} ${UI_STACK.md} *:shrink-0`}>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <InputGroup>
                      <InputGroupAddon align="block-start"><InputGroupText>Name</InputGroupText></InputGroupAddon>
                      <InputGroupInput id="wat-name" aria-label="Template name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. departure_reminder" />
                    </InputGroup>
                    <InputGroup>
                      <InputGroupAddon align="block-start"><InputGroupText>Language</InputGroupText></InputGroupAddon>
                      <InputGroupInput id="wat-lang" aria-label="Template language" value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="en" />
                    </InputGroup>
                  </div>
                  <SelectDropdown
                    id="wat-category"
                    label="Category"
                    value={category}
                    options={CATEGORY_OPTIONS}
                    onChange={(value) => setCategory(value as typeof category)}
                  />
                  <InputGroup>
                    <InputGroupAddon align="block-start"><InputGroupText>Header (optional)</InputGroupText></InputGroupAddon>
                    <InputGroupInput id="wat-header" aria-label="Template header" value={headerText} onChange={(e) => setHeaderText(e.target.value)} placeholder="Short header text" />
                  </InputGroup>
                  <InputGroup>
                    <InputGroupAddon align="block-start"><InputGroupText>Body</InputGroupText></InputGroupAddon>
                    <InputGroupTextarea
                      id="wat-body"
                      aria-label="Template body"
                      value={bodyText}
                      onChange={(e) => setBodyText(e.target.value)}
                      placeholder="Hi {{1}}, your departure to Makkah on {{2}} is confirmed."
                      rows={4}
                    />
                  </InputGroup>
                  <p className={UI_TEXT.caption}>Use <code>{"{{1}}"}</code>, <code>{"{{2}}"}</code>… for variables filled in at send time.</p>
                  <InputGroup>
                    <InputGroupAddon align="block-start"><InputGroupText>Footer (optional)</InputGroupText></InputGroupAddon>
                    <InputGroupInput id="wat-footer" aria-label="Template footer" value={footerText} onChange={(e) => setFooterText(e.target.value)} placeholder="Royal Al-Fathima Travels" />
                  </InputGroup>
                </div>
                <DialogFooter>
                  <Button disabled={busy || !name || !bodyText} onClick={handleCreate}>
                    Submit to Meta
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
      </>}
    >
      {message && <p role="status" className={UI_TEXT.bodyMuted}>{message}</p>}

      {templates.length === 0 ? (
        <Card><SettingsEmptyState>No WhatsApp templates yet.</SettingsEmptyState></Card>
      ) : (
        <DataTableSurface rowCount={templates.length}>
        <Table role="table" aria-label="WhatsApp templates" className="block @4xl/settings:table">
          <TableHeader role="rowgroup" className="sr-only @4xl/settings:not-sr-only @4xl/settings:table-header-group">
            <TableRow role="row" className={UI_TABLE.headerRow}>
              <TableHead role="columnheader" className={UI_TABLE.head}>Name</TableHead>
              <TableHead role="columnheader" className={UI_TABLE.head}>Language</TableHead>
              <TableHead role="columnheader" className={UI_TABLE.head}>Category</TableHead>
              <TableHead role="columnheader" className={UI_TABLE.head}>Status</TableHead>
              {canEdit && <TableHead role="columnheader" className={`${UI_TABLE.head} text-right`}>Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody role="rowgroup" className={`block ${UI_TABLE.body} @4xl/settings:table-row-group`}>
            {templates.map((t) => (
              <TableRow key={t.id} role="row" className="grid grid-cols-2 py-1 @4xl/settings:table-row @4xl/settings:py-0">
                <SettingsTableCell className={`${UI_TABLE.cellCompact} ${UI_TEXT.bodyStrong} col-span-2 -order-1`}>{t.name}</SettingsTableCell>
                <SettingsTableCell label="Language" className={`${UI_TABLE.cellCompact} ${UI_TEXT.meta}`}>{t.language}</SettingsTableCell>
                <SettingsTableCell label="Category" className={`${UI_TABLE.cellCompact} ${UI_TEXT.meta}`}>{displayLabel(t.category)}</SettingsTableCell>
                <SettingsTableCell label="Status" className={UI_TABLE.cellCompact}>
                  <ToneBadge tone={STATUS_TONE[t.status] ?? "neutral"} label={displayLabel(t.status)} />
                  {t.status === "REJECTED" && t.rejected_reason && (
                    <p className={`${UI_TEXT.errorCaption} mt-1`}>{t.rejected_reason}</p>
                  )}
                </SettingsTableCell>
                {canEdit && (
                  <SettingsTableCell className={`${UI_TABLE.cellCompact} col-span-2 text-left @4xl/settings:text-right`}>
                    <Button size="sm" variant="ghost" className="max-sm:min-h-11" aria-label={`Delete ${t.name}`} disabled={busy} onClick={() => handleDelete(t)}>
                      Delete
                    </Button>
                  </SettingsTableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </DataTableSurface>
      )}
    </SectionShell>
  );
}
