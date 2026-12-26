"use client";

import {
  useLayoutEffect,
  useRef,
  type ComponentProps,
} from "react";
import ReactDatePicker, {
  CalendarContainer,
  type DatePickerProps,
} from "react-datepicker";

type CalendarContainerProps = ComponentProps<typeof CalendarContainer>;

/**
 * react-datepicker uses Floating UI, which only learns the popup coordinates
 * after the popup mounts. Its first render uses translate(0px, 0px), so the
 * calendar can paint once at the top-left of its container before jumping to
 * the centered position. Hide the popper imperatively before that first paint
 * and reveal it as soon as Floating UI writes the real transform.
 */
function PositionedCalendarContainer(props: CalendarContainerProps) {
  const anchorRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const popper = anchorRef.current?.closest<HTMLElement>(
      ".react-datepicker-popper",
    );
    if (!popper) return;

    const revealWhenPositioned = () => {
      const transform = popper.style.transform;
      if (transform && transform !== "translate(0px, 0px)") {
        popper.style.removeProperty("visibility");
      }
    };

    popper.style.setProperty("visibility", "hidden");
    revealWhenPositioned();

    const observer = new MutationObserver(revealWhenPositioned);
    observer.observe(popper, {
      attributes: true,
      attributeFilter: ["style"],
    });

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={anchorRef} style={{ display: "contents" }}>
      <CalendarContainer {...props} />
    </div>
  );
}

export default function DatePicker(props: DatePickerProps) {
  return (
    <ReactDatePicker
      {...props}
      calendarContainer={PositionedCalendarContainer}
    />
  );
}
