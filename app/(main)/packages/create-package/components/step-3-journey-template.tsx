"use client";

import React, { useState } from "react";
import { Plus, Calendar, Sparkles, ChevronDown, MapPin } from "lucide-react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { PACKAGE_LIMITS } from "@/lib/validations/packages";
import {
  JOURNEY_PRESET_LENGTHS,
  type ItineraryItem,
  type PackageFormData,
} from "../types";
import type { PackageFieldErrors } from "../schemas";
import { cn } from "@/lib/utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import {
  confirmReplace,
  RowActions,
  TextAreaField,
  TextField,
  useListEditor,
} from "./shared";

interface StepJourneyTemplateProps {
  formData: PackageFormData;
  setFormData: React.Dispatch<React.SetStateAction<PackageFormData>>;
  /** Messages for this step's fields; only passed once the step has been visited and left. */
  fieldErrors?: PackageFieldErrors | null;
}

/* eslint-disable no-restricted-syntax -- fixed 10-way itinerary-category
   legend (Flight/Arrival/Hotel/…), a categorical tag colour rather than a
   status/severity signal, so it keeps its own distinct hues instead of
   routing through the tone system. */
const CATEGORY_COLORS: Record<string, string> = {
  Flight: "bg-blue-500/10 text-blue-600 border-blue-500/30",
  Arrival: "bg-indigo-500/10 text-indigo-600 border-indigo-500/30",
  Hotel: "bg-cyan-500/10 text-cyan-600 border-cyan-500/30",
  Transfer: "bg-teal-500/10 text-teal-600 border-teal-500/30",
  Ritual: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  Ziyarah: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
  Ziyarat: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
  Meal: "bg-orange-500/10 text-orange-600 border-orange-500/30",
  "Free Time": "bg-purple-500/10 text-purple-600 border-purple-500/30",
  Departure: "bg-rose-500/10 text-rose-600 border-rose-500/30",
  Other: "bg-slate-500/10 text-slate-600 border-slate-500/30",
};
/* eslint-enable no-restricted-syntax */

const CATEGORY_OPTIONS: NonNullable<ItineraryItem["category"]>[] = [
  "Flight",
  "Arrival",
  "Hotel",
  "Transfer",
  "Ritual",
  "Ziyarah",
  "Meal",
  "Free Time",
  "Departure",
  "Other",
];

/** `[title, location, category, description]` per day. */
function presetDays(
  prefix: string,
  days: [string, string, NonNullable<ItineraryItem["category"]>, string][],
): ItineraryItem[] {
  return days.map(([title, location, category, description], index) => ({
    id: `${prefix}-${index + 1}`,
    dayNumber: index + 1,
    title,
    location,
    category,
    description,
  }));
}

const STANDARD_UMRAH = presetDays("s", [
  [
    "Departure & Arrival in Makkah",
    "Colombo / Jeddah / Makkah",
    "Arrival",
    "Flight from Colombo to Jeddah. VIP Bus transfer to Makkah hotel, check-in, and orientation.",
  ],
  [
    "Perform Umrah Rituals",
    "Masjid al-Haram",
    "Ritual",
    "Guided Tawaaf and Sa'i accompanied by Mutawwif guide.",
  ],
  [
    "Makkah Ziyarah Tour",
    "Makkah Historical Sites",
    "Ziyarah",
    "Visits to Jabal Al-Noor (Cave Hira), Jabal Thawr, Mina, Arafat, and Muzdalifah.",
  ],
  [
    "Free Worship in Makkah",
    "Masjid al-Haram",
    "Free Time",
    "Personal prayers, Nafl Tawaaf, and spiritual reflection.",
  ],
  [
    "Intercity Transfer to Madinah",
    "Makkah ↔ Madinah",
    "Transfer",
    "Hotel check-out and AC VIP bus transfer to Madinah Al-Munawwarah.",
  ],
  [
    "Greetings at Rawdah Sharif",
    "Masjid an-Nabawi",
    "Ritual",
    "Guided greetings at Salam Gate and Rawdah Sharif prayer permit visit.",
  ],
  [
    "Madinah Ziyarah Tour",
    "Madinah Historical Sites",
    "Ziyarah",
    "Visits to Quba Mosque, Mount Uhud, Qiblatain Mosque, and Date Market.",
  ],
  [
    "Final Departure & Return",
    "Madinah / Jeddah / Colombo",
    "Departure",
    "Hotel check-out, transfer to airport, and flight back to Colombo.",
  ],
]);
const RAMADAN_UMRAH = presetDays("r", [
  [
    "Arrival in Makkah for Ramadan",
    "Jeddah / Makkah",
    "Arrival",
    "Arrival in Jeddah and VIP coach transfer to Makkah hotel.",
  ],
  [
    "Ramadan Umrah Rituals",
    "Masjid al-Haram",
    "Ritual",
    "Tawaaf, Sa'i, and Taraweeh prayers in Haram.",
  ],
  [
    "Iftar & Qiyam Layl in Haram",
    "Masjid al-Haram",
    "Ritual",
    "Communal Iftar and late night Qiyam prayers.",
  ],
  [
    "Makkah Ziyarah",
    "Makkah",
    "Ziyarah",
    "Guided morning visit to Jabal Al-Noor and Arafat.",
  ],
  [
    "Transfer to Madinah",
    "Makkah ↔ Madinah",
    "Transfer",
    "Transfer to Madinah Al-Munawwarah.",
  ],
  [
    "Rawdah Sharif Visit",
    "Masjid an-Nabawi",
    "Ritual",
    "Scheduled Rawdah visit and Iftar in Prophet's Mosque.",
  ],
  [
    "Madinah Historical Sites",
    "Madinah",
    "Ziyarah",
    "Visit Quba and Uhud martyrs cemetery.",
  ],
  [
    "Return Flight to Colombo",
    "Madinah / Colombo",
    "Departure",
    "Check-out and departure flight.",
  ],
]);
const STANDARD_HAJJ = presetDays("h", [
  [
    "Arrival in Saudi Arabia for Hajj",
    "Jeddah / Makkah",
    "Arrival",
    "Hajj flight arrival, entry procedures, transfer to Makkah hotel.",
  ],
  [
    "Umrah Al-Tamattu Rituals",
    "Masjid al-Haram",
    "Ritual",
    "Perform Tawaaf and Sa'i for Umrah of Hajj Tamattu.",
  ],
  [
    "8th Dhul Hijjah: Move to Mina",
    "Mina Tents",
    "Transfer",
    "Transfer to Mina tent camp for Day of Tarwiyah.",
  ],
  [
    "9th Dhul Hijjah: Day of Arafat & Muzdalifah",
    "Arafat / Muzdalifah",
    "Ritual",
    "Wuqoof in Arafat until sunset, night stay in Muzdalifah.",
  ],
  [
    "10th Dhul Hijjah: Jamarat & Tawaaf Ziyarah",
    "Jamarat / Haram",
    "Ritual",
    "Stoning Big Jamarah, Qurbani, Tahallul, and Tawaaf Al-Ifadah.",
  ],
  [
    "11th-12th Dhul Hijjah: Days of Tashreeq",
    "Mina / Jamarat",
    "Ritual",
    "Ramy of all 3 Jamarat and return to Makkah.",
  ],
  [
    "Transfer to Madinah",
    "Madinah Hotel",
    "Transfer",
    "Post-Hajj transfer to Madinah Al-Munawwarah.",
  ],
  [
    "Return Journey Home",
    "Madinah / Colombo",
    "Departure",
    "Final check-out and departure flight.",
  ],
]);

const renumber = (days: ItineraryItem[]) =>
  days.map((day, index) => ({ ...day, dayNumber: index + 1 }));

export const StepJourneyTemplate: React.FC<StepJourneyTemplateProps> = ({
  formData,
  setFormData,
  fieldErrors = null,
}) => {
  const [expandedDayId, setExpandedDayId] = useState<string | null>(
    formData.itinerary[0]?.id || null,
  );

  const days = useListEditor("itinerary", setFormData, renumber);
  const updateItineraryItem = days.update;

  const addItineraryDay = () => {
    const nextNum = formData.itinerary.length + 1;
    const newDay: ItineraryItem = {
      id: `it-${crypto.randomUUID()}`,
      dayNumber: nextNum,
      title: `Day ${nextNum}: Guided Activities`,
      location: nextNum <= 6 ? "Makkah Al-Mukarramah" : "Madinah Al-Munawwarah",
      category: "Ziyarah",
      description:
        "Scheduled prayers at Haram, guided religious instructions, and group assembly.",
      internalNotes: "",
    };
    days.add(newDay);
    setExpandedDayId(newDay.id);
  };

  const applyPreset = (
    items: ItineraryItem[],
    lengths: (typeof JOURNEY_PRESET_LENGTHS)[keyof typeof JOURNEY_PRESET_LENGTHS],
  ) => {
    if (!confirmReplace(formData.itinerary, items, "itinerary")) return;
    setFormData((prev) => ({ ...prev, ...lengths, itinerary: items }));
    setExpandedDayId(items[0]?.id || null);
  };

  const generateStandardUmrah = () =>
    applyPreset(STANDARD_UMRAH, JOURNEY_PRESET_LENGTHS.standardUmrah);
  const generateRamadanUmrah = () =>
    applyPreset(RAMADAN_UMRAH, JOURNEY_PRESET_LENGTHS.ramadanUmrah);
  const generateStandardHajj = () =>
    applyPreset(STANDARD_HAJJ, JOURNEY_PRESET_LENGTHS.standardHajj);

  const itineraryListError =
    fieldErrors?.itinerary?.[0] ?? fieldErrors?.duration?.[0];

  return (
    <div className="flex flex-col gap-5">
      {/* GROUP: day-by-day itinerary */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Day-by-day itinerary</CardTitle>
          <CardDescription>
            {formData.itinerary.length} of {formData.days} days configured.
            Exact operational dates are confirmed later in Departure Groups.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {formData.journeyType === "Hajj" ? (
              <Button
                type="button"
                variant="outline_without_border"
                onClick={generateStandardHajj}
              >
                <Sparkles className="size-3 text-primary" />
                Generate Hajj Itinerary
              </Button>
            ) : formData.journeyType === "Early Registration" ? (
              <Button
                type="button"
                variant="outline_without_border"
                onClick={generateStandardUmrah}
              >
                Add Indicative Itinerary
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline_without_border"
                  onClick={generateStandardUmrah}
                >
                  <Sparkles className="size-3 text-primary" />
                  Standard Umrah
                </Button>
                <Button
                  type="button"
                  variant="outline_without_border"
                  onClick={generateRamadanUmrah}
                >
                  <Sparkles className="size-3 text-primary" />
                  Ramadan Umrah
                </Button>
              </>
            )}

            <Button
              type="button"
              variant="default"
              className="sm:ml-auto"
              onClick={addItineraryDay}
              disabled={formData.itinerary.length >= PACKAGE_LIMITS.itineraryDays}
            >
              <Plus className="size-3.5" /> Add Day
            </Button>
          </div>

          {itineraryListError ? (
            <p className="text-xs text-destructive">{itineraryListError}</p>
          ) : null}

          {formData.itinerary.length === 0 ? (
            <div
              role="status"
              className="flex flex-col items-center gap-2 rounded-md border border-dashed py-8 text-center"
            >
              <Calendar className="size-8 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                No itinerary days yet. Choose a generator above or add a day.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {formData.itinerary.map((item, idx) => {
                const isExpanded = expandedDayId === item.id;
                const colorClass =
                  CATEGORY_COLORS[item.category || "Other"] ||
                  CATEGORY_COLORS.Other;
                const dayCount = formData.itinerary.length;

                return (
                  <Card
                    key={item.id}
                    variant="md-shadow"
                    className={cn(
                      "gap-4 px-5 py-5",
                      !isExpanded && " hover:bg-card",
                    )}
                  >
                    {/* Collapsed header: the whole row toggles for mouse
                        users; the chevron button is the keyboard path. */}
                    <CardHeader
                      className="cursor-pointer"
                      onClick={() =>
                        setExpandedDayId(isExpanded ? null : item.id)
                      }
                    >
                      <CardTitle className="text-sm">{item.title}</CardTitle>
                      <CardDescription className="flex flex-wrap items-center gap-2 text-xs">
                        <span>Day {item.dayNumber}</span>
                        {item.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="size-3" /> {item.location}
                          </span>
                        )}
                        <Badge
                          variant="outline"
                          className={cn("border-none", colorClass)}
                        >
                          {item.category || "Ziyarah"}
                        </Badge>
                      </CardDescription>
                      <CardAction
                        className="flex items-center gap-0.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <RowActions
                          noun="day"
                          number={item.dayNumber}
                          index={idx}
                          count={dayCount}
                          onMove={days.move}
                          onRemove={days.remove}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="min-h-0 px-0"
                          aria-expanded={isExpanded}
                          aria-label={
                            isExpanded
                              ? `Collapse day ${item.dayNumber}`
                              : `Edit day ${item.dayNumber}`
                          }
                          onClick={() =>
                            setExpandedDayId(isExpanded ? null : item.id)
                          }
                        >
                          <ChevronDown
                            className={cn(
                              "transition-transform",
                              isExpanded && "rotate-180",
                            )}
                          />
                        </Button>
                      </CardAction>
                    </CardHeader>

                    {isExpanded && (
                      <CardContent className="flex flex-col gap-4">
                        <div className="grid grid-cols-1 gap-3 @xl:grid-cols-3">
                          <div className="@xl:col-span-2">
                            <TextField
                              label="Title"
                              required
                              maxLength={PACKAGE_LIMITS.title}
                              value={item.title}
                              onChange={(e) =>
                                updateItineraryItem(idx, {
                                  title: e.target.value,
                                })
                              }
                            />
                          </div>

                          <TextField
                            label="Location"
                            required
                            maxLength={PACKAGE_LIMITS.shortText}
                            value={item.location || ""}
                            onChange={(e) =>
                              updateItineraryItem(idx, {
                                location: e.target.value,
                              })
                            }
                            placeholder="e.g. Makkah"
                            className="text-xs"
                          />
                        </div>

                        {/* Category tag selection */}
                        <div
                          role="group"
                          aria-label={`Category for day ${item.dayNumber}`}
                          className="flex flex-col mt-2 gap-2"
                        >
                          <span className="text-xs font-medium text-muted-foreground">
                            Category Tag{" "}
                            <span className="text-destructive">*</span>
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {CATEGORY_OPTIONS.map((tag) => (
                              <Button
                                key={tag}
                                type="button"
                                size="sm"
                                className="min-h-0"
                                variant={
                                  item.category === tag
                                    ? "default"
                                    : "outline_without_border"
                                }
                                aria-pressed={item.category === tag}
                                onClick={() =>
                                  updateItineraryItem(idx, { category: tag })
                                }
                              >
                                {tag}
                              </Button>
                            ))}
                          </div>
                        </div>

                        {/* Descriptions */}
                        <div className="grid grid-cols-1 mt-4 gap-3 @xl:grid-cols-2">
                          <TextAreaField
                            label="Pilgrim-facing Description"
                            required
                            groupClassName="h-auto"
                            rows={3}
                            placeholder="Detailed activities, assembly points, guided tours..."
                            value={item.description}
                            onChange={(e) =>
                              updateItineraryItem(idx, {
                                description: e.target.value,
                              })
                            }
                            className="text-xs"
                          />

                          <InputGroup className="h-auto">
                            <InputGroupAddon align="block-start">
                              <InputGroupText
                                className={cn("font-medium", TONE_TEXT.warning)}
                              >
                                Internal Operations Note (Hidden from Pilgrims)
                              </InputGroupText>
                            </InputGroupAddon>
                            <InputGroupTextarea
                              aria-label="Internal operations note"
                              maxLength={PACKAGE_LIMITS.longText}
                              rows={3}
                              placeholder="Bus pickup timings, guide assignments, luggage handling instructions..."
                              value={item.internalNotes || ""}
                              onChange={(e) =>
                                updateItineraryItem(idx, {
                                  internalNotes: e.target.value,
                                })
                              }
                              className="text-xs"
                            />
                          </InputGroup>
                        </div>
                      </CardContent>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </section>
    </div>
  );
};

export default StepJourneyTemplate;
