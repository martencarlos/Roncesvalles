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
 * the centered position.
 *
 * Hide the popper before that first paint. Floating UI writes the final
 * transform asynchronously, so after it changes we wait until the rendered
 * position has been stable for two animation frames before revealing the
 * popup. Removing the hidden state in the same task as the transform update
 * can still let the browser paint the old position for one frame.
 */
function PositionedCalendarContainer(props: CalendarContainerProps) {
  const anchorRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const popper = anchorRef.current?.closest<HTMLElement>(
      ".react-datepicker-popper",
    );
    if (!popper) return;

    popper.style.setProperty("visibility", "hidden");

    const initialRect = popper.getBoundingClientRect();
    let lastLeft = initialRect.left;
    let lastTop = initialRect.top;
    let stableFrames = 0;
    let frameId = 0;

    const revealWhenSettled = () => {
      frameId = 0;
      const transform = popper.style.transform;
      if (!transform || transform === "translate(0px, 0px)") {
        stableFrames = 0;
        return;
      }

      const rect = popper.getBoundingClientRect();
      const stable =
        Math.abs(rect.left - lastLeft) <= 0.5 &&
        Math.abs(rect.top - lastTop) <= 0.5;
      lastLeft = rect.left;
      lastTop = rect.top;
      stableFrames = stable ? stableFrames + 1 : 1;

      if (stableFrames >= 2) {
        popper.style.removeProperty("visibility");
        observer.disconnect();
        return;
      }

      frameId = requestAnimationFrame(revealWhenSettled);
    };

    const observer = new MutationObserver(() => {
      if (!frameId) frameId = requestAnimationFrame(revealWhenSettled);
    });
    observer.observe(popper, {
      attributes: true,
      attributeFilter: ["style"],
    });

    return () => {
      observer.disconnect();
      if (frameId) cancelAnimationFrame(frameId);
    };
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
