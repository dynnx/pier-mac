// What may leave this Harbor for a simple room. Titles, ids and pictures from the big public
// catalogues are fine; addresses are not, because they can carry a sign-in (a Plex or Jellyfin
// picture, a debrid link, an add-on with a key in its address) or name a folder on this computer.
// The same rules are applied to what comes in, so nobody in the room can make a guest's Harbor load
// a picture from an address of their own and learn where that guest is.

import { nickname } from "./code";

const PICTURE_KEYS = new Set([
  "poster",
  "posterUrl",
  "background",
  "backgroundUrl",
  "logo",
  "logoUrl",
]);
const TITLE_KEYS = new Set(["mediaTitle", "title", "name"]);
const ID_KEYS = new Set(["id", "mediaId"]);
const PUBLIC_PICTURES =
  /(^|\.)(tmdb\.org|metahub\.space|thetvdb\.com|anilist\.co|kitsu\.(app|io)|anili\.st|myanimelist\.net|media-amazon\.com|fanart\.tv|tvmaze\.com|ytimg\.com|strem\.io)$/;
const AVATAR_CHARS = 30_000;

export function publicPicture(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 500) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (!PUBLIC_PICTURES.test(url.hostname)) return null;
    return `https://${url.hostname}${url.pathname}`;
  } catch {
    return null;
  }
}

const isPrivatePlace = (text: string) => /^([a-z-]+:)?(local|url|file):|:\/\//i.test(text);
const isPrivateText = (text: string) => isPrivatePlace(text) || /[\\/]/.test(text);

/** An id the other side can still compare, without the address or path inside it. */
export function publicId(id: string): string {
  return isPrivateText(id) ? `private:${nickname(id)}` : id;
}

function publicTitle(title: string): string {
  return /:\/\//.test(title) ? "" : title;
}

function avatar(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (/^data:image\/(png|webp|jpeg|gif);base64,/i.test(value))
    return value.length <= AVATAR_CHARS ? value : null;
  return publicPicture(value);
}

/** The same message with everything private taken out. Never changes the one it is given. */
export function scrub<T>(value: T): T {
  return clean(value, 0) as T;
}

function clean(value: unknown, depth: number): unknown {
  if (depth > 8) return undefined;
  if (Array.isArray(value)) return value.slice(0, 200).map((v) => clean(v, depth + 1));
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  const from = value as Record<string, unknown>;
  for (const [key, v] of Object.entries(from)) {
    if (PICTURE_KEYS.has(key)) {
      const id = typeof from.mediaId === "string" ? from.mediaId : from.id;
      const picture = publicPicture(v) ?? standIn(key, v, id);
      if (picture) out[key] = picture;
      else if (v === null) out[key] = null;
    } else if (key === "avatar") out[key] = avatar(v);
    else if (ID_KEYS.has(key) && typeof v === "string") out[key] = publicId(v);
    else if (key === "path" && typeof v === "string")
      out[key] = isPrivatePlace(v) ? publicId(v) : v;
    // Only the address of an add-on says which one it is, and that address can hold a key.
    else if (key === "addonId") {
      if (typeof v === "string" && !isPrivateText(v)) out[key] = v;
    } else if (TITLE_KEYS.has(key) && typeof v === "string") out[key] = publicTitle(v);
    else out[key] = clean(v, depth + 1);
  }
  return out;
}

/** A private picture of a title everyone knows is swapped for the public one. */
function standIn(key: string, value: unknown, id: unknown): string | null {
  if (typeof value !== "string" || typeof id !== "string") return null;
  const imdb = /^tt\d{5,12}/.exec(id)?.[0];
  if (!imdb) return null;
  if (key.startsWith("poster")) return `https://images.metahub.space/poster/medium/${imdb}/img`;
  if (key.startsWith("background"))
    return `https://images.metahub.space/background/medium/${imdb}/img`;
  return null;
}
