"use client";

import { Check, ChevronDown } from "lucide-react";
import * as React from "react";

import {
  Tabs as TabsPrimitive,
  TabsList as TabsListPrimitive,
  TabsTrigger as TabsTriggerPrimitive,
  TabsContent as TabsContentPrimitive,
  TabsContents as TabsContentsPrimitive,
  TabsHighlight as TabsHighlightPrimitive,
  TabsHighlightItem as TabsHighlightItemPrimitive,
  type TabsProps as TabsPrimitiveProps,
  type TabsListProps as TabsListPrimitiveProps,
  type TabsTriggerProps as TabsTriggerPrimitiveProps,
  type TabsContentProps as TabsContentPrimitiveProps,
  type TabsContentsProps as TabsContentsPrimitiveProps,
  useTabs,
} from "@/components/animate-ui/primitives/animate/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type TabsProps = TabsPrimitiveProps;

function Tabs({ className, ...props }: TabsProps) {
  return (
    <TabsPrimitive
      className={cn("flex flex-col rounded-sm gap-2", className)}
      {...props}
    />
  );
}

type TabsListProps = TabsListPrimitiveProps;

/** True for a trigger that doesn't fit on the row and lives in "More". */
const TabOverflowContext = React.createContext(false);

const MORE_CLASS =
  "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-sm px-3 py-1 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-muted data-popup-open:bg-muted";

const OFF_ROW_CLASS = "invisible absolute top-0 left-0 pointer-events-none";

/**
 * One row of tabs that never wraps. Triggers that don't fit are listed in a
 * "More" menu at the right. On a phone the row scrolls sideways instead: a menu
 * there would leave only one or two tabs in sight.
 */
function TabsList({
  className,
  mdShadow,
  children,
  ...props
}: TabsListProps) {
  const { activeValue } = useTabs();
  const items = React.Children.toArray(children) as React.ReactElement<
    TabsTriggerProps & { children?: React.ReactNode }
  >[];

  const containerRef = React.useRef<HTMLDivElement>(null);
  const barRef = React.useRef<HTMLDivElement>(null);
  const moreRef = React.useRef<HTMLSpanElement>(null);
  const [layout, setLayout] = React.useState<{
    fit: number;
    naturalWidth?: number;
  }>({ fit: Number.POSITIVE_INFINITY });

  const measure = React.useCallback(() => {
    const container = containerRef.current;
    const bar = barRef.current;
    const more = moreRef.current;
    const list = bar?.querySelector<HTMLElement>('[role="tablist"]');
    // A hidden tab list measures as zero; keep what we had until it is shown.
    if (!container || !bar || !list || !more || !container.clientWidth) return;

    const style = getComputedStyle(bar);
    const inset =
      parseFloat(style.paddingLeft) +
      parseFloat(style.paddingRight) +
      parseFloat(style.borderLeftWidth) +
      parseFloat(style.borderRightWidth);
    const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
    const widths = Array.from(list.children, (item) =>
      Math.ceil(item.getBoundingClientRect().width),
    );
    const naturalWidth = Math.ceil(
      widths.reduce((sum, width) => sum + width, inset) +
        gap * Math.max(0, widths.length - 1),
    );

    let fit = widths.length;
    const scrolls = window.matchMedia("(max-width: 639px)").matches;
    if (!scrolls && naturalWidth > container.clientWidth) {
      let used = inset + Math.ceil(more.getBoundingClientRect().width);
      fit = 0;
      while (used + widths[fit] + gap <= container.clientWidth) {
        used += widths[fit] + gap;
        fit += 1;
      }
    }

    setLayout((previous) =>
      previous.fit === fit && previous.naturalWidth === naturalWidth
        ? previous
        : { fit, naturalWidth },
    );
  }, []);

  // After every render, so renamed tabs and changed counts are picked up.
  React.useLayoutEffect(measure);
  React.useEffect(() => {
    const observer = new ResizeObserver(measure);
    if (containerRef.current) observer.observe(containerRef.current);
    // The row itself changes size when a web font arrives.
    if (barRef.current) observer.observe(barRef.current);
    return () => observer.disconnect();
  }, [measure]);

  // A tab picked elsewhere (a link, a card) may be off the side of a phone row.
  React.useEffect(() => {
    const bar = barRef.current;
    const active = bar?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!bar || !active || bar.scrollWidth <= bar.clientWidth) return;
    const row = bar.getBoundingClientRect();
    const tab = active.getBoundingClientRect();
    bar.scrollLeft += tab.left - row.left - (row.width - tab.width) / 2;
  }, [activeValue]);

  const overflow = items.slice(layout.fit);
  const activeOverflows = overflow.some(
    (item) => item.props.value === activeValue,
  );

  /** Clicks the hidden trigger, so its own handlers run as usual. */
  const select = (index: number) =>
    barRef.current
      ?.querySelectorAll<HTMLElement>('[role="tab"]')
      [index]?.click();

  return (
    <div ref={containerRef} className="min-w-0 max-w-full">
      <TabsHighlightPrimitive className="absolute z-0  inset-0  rounded-sm bg-background dark:border-input dark:bg-input/30 shadow-sm">
        <div
          ref={barRef}
          className={cn(
            "relative bg-white w-fit max-w-full overflow-hidden max-sm:overflow-x-auto max-sm:no-scrollbar gap-2 dark:bg-card border-[0.2px] border-muted-foreground/5 text-muted-foreground flex min-h-10 items-center rounded-sm px-1 py-1",
            "shadow-xs dark:shadow-md",
            mdShadow && "shadow-xs dark:shadow-md",
            className,
          )}
        >
          <TabsListPrimitive
            className="flex min-w-0 items-center gap-2"
            {...props}
          >
            {items.map((item, index) => (
              <TabOverflowContext.Provider
                key={item.key}
                value={index >= layout.fit}
              >
                {item}
              </TabOverflowContext.Provider>
            ))}
          </TabsListPrimitive>

          {/* Stays mounted so its width can be measured. */}
          <span
            ref={moreRef}
            className={cn("shrink-0", overflow.length === 0 && OFF_ROW_CLASS)}
          >
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    aria-label={
                      activeOverflows
                        ? "More tabs, current tab is inside"
                        : "More tabs"
                    }
                    className={cn(
                      MORE_CLASS,
                      activeOverflows && "bg-primary/10 text-primary",
                    )}
                  />
                }
              >
                More <ChevronDown className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48">
                {overflow.map((item, index) => (
                  <DropdownMenuItem
                    key={item.key}
                    disabled={item.props.disabled}
                    className={cn(
                      item.props.value === activeValue && "text-primary",
                    )}
                    onClick={() => select(layout.fit + index)}
                  >
                    {item.props.children}
                    {item.props.value === activeValue && (
                      <Check className="ml-auto" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        </div>
      </TabsHighlightPrimitive>
      {/* Lets a shrink-to-fit parent grow again once there is room. */}
      <div
        aria-hidden="true"
        className="h-0 max-w-full"
        style={{ width: layout.naturalWidth }}
      />
    </div>
  );
}

type TabsTriggerProps = TabsTriggerPrimitiveProps;

function TabsTrigger({ className, ...props }: TabsTriggerProps) {
  const offRow = React.useContext(TabOverflowContext);

  return (
    <TabsHighlightItemPrimitive
      value={props.value}
      className={cn(
        "w-fit shrink-0 ring-0! border-none! outline-none",
        offRow && OFF_ROW_CLASS,
      )}
    >
      <TabsTriggerPrimitive
        className={cn(
          "data-[state=active]:text-primary! px-3 py-1  ring-transparent! border-transparent! outline-transparent dark:data-[state=active]:ring-0! data-[state=active]:border-transparent! data-[state=active]:outline-none! outline-none! data-[state=active]:bg-primary/10 ring-0!  data-[state=active]:border-none text-muted-foreground inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm w-full min-h-full text-sm font-medium whitespace-nowrap transition-colors duration-500 ease-in-out   disabled:pointer-events-none disabled:opacity-70 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
          className,
        )}
        {...props}
      />
    </TabsHighlightItemPrimitive>
  );
}

type TabsContentsProps = TabsContentsPrimitiveProps;

function TabsContents(props: TabsContentsProps) {
  return <TabsContentsPrimitive {...props} />;
}

type TabsContentProps = TabsContentPrimitiveProps;

function TabsContent({ className, ...props }: TabsContentProps) {
  return (
    <TabsContentPrimitive
      className={cn("outline-none", className)}
      {...props}
    />
  );
}

export {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContents,
  TabsContent,
  type TabsProps,
  type TabsListProps,
  type TabsTriggerProps,
  type TabsContentsProps,
  type TabsContentProps,
};
