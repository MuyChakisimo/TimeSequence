// Changing the order of a sequence, for the main screen and the editor.
//
// Moving a section keeps the transitions in their places, so they stay between
// sections. Moving a transition puts it exactly where it is dropped.

// Moves a part before another one, or last when beforeId is null.
export function reorder(parts, id, beforeId) {
  const moved = parts.find((part) => part.id === id);
  if (!moved || id === beforeId) return parts;

  if (moved.transition) {
    const rest = parts.filter((part) => part !== moved);
    const at = beforeId ? rest.findIndex((part) => part.id === beforeId) : rest.length;
    rest.splice(at, 0, moved);
    return rest;
  }

  const from = beforeId ? parts.findIndex((part) => part.id === beforeId) : parts.length;
  const target = parts.slice(from).find((part) => !part.transition && part !== moved);
  const sections = parts.filter((part) => !part.transition && part !== moved);
  sections.splice(target ? sections.indexOf(target) : sections.length, 0, moved);
  return parts.map((part) => (part.transition ? part : sections.shift()));
}

// The neighbor a part trades places with when moved one step (-1 or 1).
export function neighbor(parts, id, direction) {
  const moved = parts.find((part) => part.id === id);
  const list = moved?.transition ? parts : parts.filter((part) => !part.transition);
  return list[list.indexOf(moved) + direction] ?? null;
}

export function swap(parts, id, otherId) {
  const [a, b] = [id, otherId].map((key) => parts.find((part) => part.id === key));
  return parts.map((part) => (part === a ? b : part === b ? a : part));
}
