"use client";

import { ArrowDown, ArrowUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { InputGroupTextarea } from "@/components/ui/input-group";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";
import {
  EMOJI_LEVELS,
  ENQUIRY_QUESTION_OPTIONS,
  HANDOFF_STYLES,
  MESSAGE_FORMATS,
  PACKAGE_DETAIL_OPTIONS,
  PACKAGE_ENQUIRY_STYLES,
  REPLY_LENGTHS,
  type AiBehaviour,
} from "@/lib/validations/ai-behaviour";

import { CheckboxGroup } from "../settings/components/checkbox-group";
import { Field } from "../settings/components/field";
import { SettingToggleList, SettingToggleRow } from "../settings/components/setting-toggle-row";
import { SettingsGroup } from "../settings/components/settings-group";
import { RadioField } from "./radio-field";

const REPLY_LENGTH_LABELS: Record<(typeof REPLY_LENGTHS)[number], string> = {
  SHORT: "Very short (1-3 sentences)",
  BALANCED: "Balanced",
  DETAILED: "Detailed when asked",
};
const EMOJI_LABELS: Record<(typeof EMOJI_LEVELS)[number], string> = {
  NONE: "No emoji",
  LIGHT: "A little",
  FREE: "Freely",
};
const FORMAT_LABELS: Record<(typeof MESSAGE_FORMATS)[number], string> = {
  PLAIN: "Plain sentences",
  BULLETS: "Bullet lines and bold",
};
const PACKAGE_ENQUIRY_LABELS: Record<(typeof PACKAGE_ENQUIRY_STYLES)[number], { title: string; hint: string }> = {
  ASK_FIRST: { title: "Ask first, then show", hint: "Asks how many are travelling before listing anything." },
  SHORT_SUMMARY: { title: "Short summary, then ask", hint: "Name, dates and starting price; details only when they pick one." },
  FULL_DETAILS: { title: "Show full details straight away", hint: "Lists every open departure with the details you tick below." },
};
const HANDOFF_LABELS: Record<(typeof HANDOFF_STYLES)[number], { title: string; hint: string }> = {
  AFTER_ENQUIRY: { title: "After collecting the enquiry", hint: "Tells the customer your team will follow up, then hands over." },
  WHEN_ASKED: { title: "Only when the customer asks", hint: "Keeps helping until they ask for a person." },
  OFFER_ALWAYS: { title: "Always offer a person", hint: "Mentions that a colleague can take over after each answer." },
};

export function AiBehaviourFields({
  behaviour,
  onChange,
  canEdit,
}: {
  behaviour: AiBehaviour;
  onChange: (next: AiBehaviour) => void;
  canEdit: boolean;
}) {
  const patch = (partial: Partial<AiBehaviour>) => onChange({ ...behaviour, ...partial });

  const toggleDetail = (key: string) =>
    patch({
      detailsToShow: behaviour.detailsToShow.includes(key)
        ? behaviour.detailsToShow.filter((item) => item !== key)
        : [...behaviour.detailsToShow, key],
    });

  const toggleQuestion = (key: string) =>
    patch({
      questionsToAsk: behaviour.questionsToAsk.includes(key)
        ? behaviour.questionsToAsk.filter((item) => item !== key)
        : [...behaviour.questionsToAsk, key],
    });

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const next = [...behaviour.questionsToAsk];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    patch({ questionsToAsk: next });
  };

  const questionLabel = (key: string) => ENQUIRY_QUESTION_OPTIONS.find((option) => option.key === key)?.label ?? key;

  return (
    <SettingsGroup
      title="How the assistant talks"
      description="Choose how replies look and what the assistant asks. These apply to every new reply, on any channel, once saved."
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <RadioField
          label="Reply length"
          value={behaviour.replyLength}
          onChange={(replyLength) => patch({ replyLength })}
          disabled={!canEdit}
          options={REPLY_LENGTHS.map((value) => ({ value, title: REPLY_LENGTH_LABELS[value] }))}
        />
        <RadioField
          label="Emoji"
          value={behaviour.emoji}
          onChange={(emoji) => patch({ emoji })}
          disabled={!canEdit}
          options={EMOJI_LEVELS.map((value) => ({ value, title: EMOJI_LABELS[value] }))}
        />
        <RadioField
          label="Message style"
          value={behaviour.format}
          onChange={(format) => patch({ format })}
          disabled={!canEdit}
          options={MESSAGE_FORMATS.map((value) => ({ value, title: FORMAT_LABELS[value] }))}
        />
      </div>

      <RadioField
        label="When a customer asks about packages"
        value={behaviour.packageEnquiry}
        onChange={(packageEnquiry) => patch({ packageEnquiry })}
        disabled={!canEdit}
        options={PACKAGE_ENQUIRY_STYLES.map((value) => ({ value, ...PACKAGE_ENQUIRY_LABELS[value] }))}
      />

      <CheckboxGroup
        label="Details to include when showing a package"
        hint="The assistant only states what your package data actually contains, so ticking Hotels does nothing until hotels are confirmed for that departure."
        columns
        options={PACKAGE_DETAIL_OPTIONS.map((option) => ({ value: option.key, label: option.label }))}
        selected={behaviour.detailsToShow}
        onToggle={toggleDetail}
        disabled={!canEdit}
      />

      <CheckboxGroup
        label="Questions to ask a new enquiry, in this order"
        columns
        options={ENQUIRY_QUESTION_OPTIONS.map((option) => ({ value: option.key, label: option.label }))}
        selected={behaviour.questionsToAsk}
        onToggle={toggleQuestion}
        disabled={!canEdit}
      />

      {behaviour.questionsToAsk.length > 1 && (
        <ol aria-label="Question order" className="divide-y divide-border/20 rounded-sm bg-muted/40 px-3">
          {behaviour.questionsToAsk.map((key, index) => (
            <li key={key} className={`${UI_ROW.split} min-h-11 py-1.5`}>
              <span className={UI_TEXT.body}>
                {index + 1}. {questionLabel(key)}
              </span>
              {canEdit && (
                <span className={UI_ROW.tight}>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Move ${questionLabel(key)} up`}
                    disabled={index === 0}
                    onClick={() => moveQuestion(index, -1)}
                  >
                    <ArrowUp className={UI_ICON.sm} />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Move ${questionLabel(key)} down`}
                    disabled={index === behaviour.questionsToAsk.length - 1}
                    onClick={() => moveQuestion(index, 1)}
                  >
                    <ArrowDown className={UI_ICON.sm} />
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ol>
      )}

      <SettingToggleList>
        <SettingToggleRow
          label="Ask only one question per message"
          checked={behaviour.oneQuestionAtATime}
          onCheckedChange={(oneQuestionAtATime) => patch({ oneQuestionAtATime })}
          disabled={!canEdit}
        />
      </SettingToggleList>

      <RadioField
        label="When a person from your team takes over"
        value={behaviour.handoff}
        onChange={(handoff) => patch({ handoff })}
        disabled={!canEdit}
        options={HANDOFF_STYLES.map((value) => ({ value, ...HANDOFF_LABELS[value] }))}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Greeting (optional)">
          <InputGroupTextarea
            value={behaviour.greeting}
            onChange={(event) => patch({ greeting: event.target.value })}
            disabled={!canEdit}
            rows={3}
            maxLength={400}
            placeholder="Assalamu alaikum! Welcome to Royal Fathima Travels. How can we help with your Umrah or Hajj plans?"
          />
        </Field>
        <Field label="Closing message (optional)">
          <InputGroupTextarea
            value={behaviour.closing}
            onChange={(event) => patch({ closing: event.target.value })}
            disabled={!canEdit}
            rows={3}
            maxLength={400}
            placeholder="Thank you! Our team will call you within one hour."
          />
        </Field>
      </div>

      <Field label="Your own rules (optional)">
        <InputGroupTextarea
          value={behaviour.extraRules}
          onChange={(event) => patch({ extraRules: event.target.value })}
          disabled={!canEdit}
          rows={4}
          maxLength={2000}
          placeholder="Anything else, in plain words. For example: never discuss visa fees; always mention we run family groups; offer a call after 6 pm."
        />
      </Field>
    </SettingsGroup>
  );
}
