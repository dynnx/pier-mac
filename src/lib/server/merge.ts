// Two browsers changed the same saved value. This joins both changes instead of losing one.

type Fields = Record<string, unknown>;

const isFields = (v: unknown): v is Fields =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function same(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

const ID_FIELDS = ["id", "_id", "key", "metaId", "url", "transportUrl"];

/** What tells the items of a list apart, or null when nothing does. */
function idOf(lists: unknown[][]): ((item: unknown) => string) | null {
  const items = lists.flat();
  if (items.every((item) => typeof item === "string" || typeof item === "number")) return String;
  if (!items.every(isFields)) return null;
  const field = ID_FIELDS.find((name) =>
    items.every((item) => typeof item[name] === "string" || typeof item[name] === "number"),
  );
  if (!field) return null;
  const id = (item: unknown) => String((item as Fields)[field]);
  return lists.every((list) => new Set(list.map(id)).size === list.length) ? id : null;
}

function mergeLists(base: unknown[], mine: unknown[], theirs: unknown[]): unknown[] {
  const id = idOf([base, mine, theirs]);
  if (!id) return mine;
  const had = new Map(base.map((item) => [id(item), item]));
  const other = new Map(theirs.map((item) => [id(item), item]));
  const out: unknown[] = [];
  for (const item of mine) {
    const key = id(item);
    if (other.has(key)) out.push(mergeValues(had.get(key), item, other.get(key)));
    // Gone over there: it stays gone, unless it is new or changed here.
    else if (!had.has(key) || !same(had.get(key), item)) out.push(item);
  }
  const here = new Set(mine.map(id));
  theirs.forEach((item, at) => {
    const key = id(item);
    if (here.has(key)) return;
    if (!had.has(key) || !same(had.get(key), item)) out.splice(Math.min(at, out.length), 0, item);
  });
  return out;
}

export function mergeValues(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  if (isFields(mine) && isFields(theirs)) {
    const had = isFields(base) ? base : {};
    const out: Fields = {};
    for (const name of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const value = mergeValues(had[name], mine[name], theirs[name]);
      if (value !== undefined) out[name] = value;
    }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs))
    return mergeLists(Array.isArray(base) ? base : [], mine, theirs);
  return mine;
}

/** The same for saved text. Text that is not JSON can't be joined: the newest change here wins. */
export function mergeText(
  base: string | null,
  mine: string | null,
  theirs: string | null,
): string | null {
  if (mine === theirs || theirs === base) return mine;
  if (mine === base) return theirs;
  if (mine === null || theirs === null) return mine ?? theirs;
  try {
    const merged = mergeValues(base === null ? undefined : JSON.parse(base), JSON.parse(mine), JSON.parse(theirs));
    return JSON.stringify(merged);
  } catch {
    return mine;
  }
}
