import { h, slot } from "../core/dom.js";
import { t } from "../core/i18n.js";
import { formatDuration } from "../core/time.js";
import { enableDragSort } from "../core/drag_sort.js";

export function setupSequenceStrip({ bus, engine }) {
  const summary = h("div", { class: "strip-summary" });
  const track = h("ol", { class: "strip-track" });
  slot("sequence").append(summary, track);
  let shownId = null;

  const drag = enableDragSort(track, {
    canMove: (id) => engine.canMove(id),
    onDrop: (id, beforeId) => engine.movePart(id, beforeId),
    onNudge: (id, direction) => engine.nudge(id, direction),
    onTap: (id) => bus.emit("part:edit", id),
  });

  const box = (segment, state) => {
    if (segment.kind === "gap") {
      return h("li", {},
        h("button", {
          type: "button",
          class: `strip-gap is-${state}`,
          "data-part": segment.id,
          "aria-label": `${t("transition")} ${formatDuration(segment.seconds)}`,
          "aria-current": state === "current" && "step",
          title: t("transition"),
        }, formatDuration(segment.seconds)));
    }
    return h("li", {},
      h("button", {
        type: "button",
        class: `strip-box is-${state} section-${segment.section}`,
        "data-part": segment.id,
        "aria-current": state === "current" && "step",
        title: segment.title,
      },
        h("span", { class: "strip-title" }, segment.title || t("untitled")),
        h("span", { class: "strip-time" }, formatDuration(segment.seconds), segment.auto && h("small", {}, t("auto")))));
  };

  bus.on("change", ({ plan, index, status, phase, extraSeconds, sequence }) => {
    drag.cancel();
    const past = phase !== "part" || status === "done";
    slot("sequence").hidden = !plan.segments.length;

    summary.replaceChildren(
      h("span", { class: "strip-name" }, sequence.name || t("sequence")),
      h("span", { class: `strip-total ${plan.overBy ? "is-over" : ""}` },
        plan.overBy ? `⚠️ ${t("overLimit", { time: formatDuration(plan.overBy) })} · ` : "",
        `${t("total")} ${formatDuration(plan.total)}`,
        plan.limitSec ? ` ${t("ofLimit", { limit: formatDuration(plan.limitSec) })}` : ""),
    );

    const scroll = track.scrollLeft;
    track.replaceChildren(
      ...plan.segments.map((segment, i) =>
        box(segment, past || i < index ? "done" : i === index ? "current" : "ahead")),
      ...(extraSeconds
        ? [h("li", { class: `strip-extra is-${phase === "extra" ? "current" : "ahead"}` },
            h("span", { class: "strip-title" }, t("extraTime")),
            h("span", { class: "strip-time" }, `+${formatDuration(extraSeconds)}`))]
        : []),
    );
    track.scrollLeft = scroll;

    const id = `${phase}:${plan.segments[index]?.id}`;
    if (id !== shownId) {
      shownId = id;
      const current = track.querySelector(".is-current");
      const target = current?.closest("li");
      if (target) {
        track.scrollTo({
          left: target.offsetLeft - (track.clientWidth - target.offsetWidth) / 2,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
      }
    }
  });
}
