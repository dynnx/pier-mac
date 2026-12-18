// A simple room has no server of its own: its code is everything. From the code both sides make the
// same key and the same topic on the public message servers, so whoever runs those servers sees
// scrambled bytes under a random name and nothing else. Byte for byte the same in every Harbor
// (see OTHER-APPS.md of this feature):
// - code: 8 letters and digits of ROOM_CODE_ALPHABET, shown as ABCD-EFGH, never starting with "LT"
//   (that is a listening room);
// - PBKDF2-HMAC-SHA256(code, "harbor-together|1", 600 000 rounds, 48 bytes): the first 32 bytes are
//   the AES-256-GCM key, the last 16 in lower-case hex are the topic;
// - a sealed message: 0x01, a 12-byte nonce, the ciphertext with its 16-byte tag, with
//   `harbor-together|1|<lane>` as additional data.
// Sealing is synchronous (@noble) so that a last "I'm leaving" still goes out while a page closes.

import { gcm } from "@noble/ciphers/aes";
import { pbkdf2Async } from "@noble/hashes/pbkdf2";
import { sha256 } from "@noble/hashes/sha2";
import { ROOM_CODE_ALPHABET } from "../protocol";

export const SIMPLE_CODE_LENGTH = 8;
const LABEL = "harbor-together|1";
const ROUNDS = 600_000;
const VERSION = 1;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export type RoomKeys = { key: Uint8Array; topic: string };
/** "u" goes up to the Harbor that runs the room, "d" comes down to everyone. */
export type Lane = "u" | "d";

export function generateSimpleCode(): string {
  const n = ROOM_CODE_ALPHABET.length;
  for (;;) {
    // 32 letters, so a byte's remainder favours none of them.
    const bytes = crypto.getRandomValues(new Uint8Array(SIMPLE_CODE_LENGTH));
    const code = [...bytes].map((b) => ROOM_CODE_ALPHABET[b % n]).join("");
    if (!code.startsWith("LT")) return code;
  }
}

export function isSimpleCode(code: string): boolean;
export function isSimpleCode(code: string | null | undefined): code is string;
export function isSimpleCode(code: string | null | undefined): boolean {
  return (
    typeof code === "string" &&
    code.length === SIMPLE_CODE_LENGTH &&
    !code.startsWith("LT") &&
    [...code].every((c) => ROOM_CODE_ALPHABET.includes(c))
  );
}

/** ABCD-EFGH for a simple code; any other code as it is. */
export function showCode(code: string): string {
  return isSimpleCode(code) ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

const made = new Map<string, Promise<RoomKeys>>();

export function roomKeys(code: string): Promise<RoomKeys> {
  const known = made.get(code);
  if (known) return known;
  const keys = stretch(code).then((raw) => ({
    key: raw.slice(0, 32),
    topic: [...raw.slice(32)].map((b) => b.toString(16).padStart(2, "0")).join(""),
  }));
  made.set(code, keys);
  keys.catch(() => made.delete(code));
  if (made.size > 4) made.delete(made.keys().next().value as string);
  return keys;
}

// Pages served over plain http get no WebCrypto; @noble does the same sums there, a little slower.
async function stretch(code: string): Promise<Uint8Array> {
  const words = encoder.encode(code);
  const salt = encoder.encode(LABEL);
  if (typeof crypto.subtle?.deriveBits !== "function")
    return pbkdf2Async(sha256, words, salt, {
      c: ROUNDS,
      dkLen: 48,
      asyncTick: 20,
    });
  const base = await crypto.subtle.importKey("raw", words, "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS },
      base,
      48 * 8,
    ),
  );
}

const about = (lane: Lane) => encoder.encode(`${LABEL}|${lane}`);

export function seal(keys: RoomKeys, lane: Lane, value: unknown): Uint8Array {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const box = gcm(keys.key, nonce, about(lane)).encrypt(encoder.encode(JSON.stringify(value)));
  const out = new Uint8Array(13 + box.length);
  out[0] = VERSION;
  out.set(nonce, 1);
  out.set(box, 13);
  return out;
}

/** Null for anything that was not sealed with this room's key. */
export function unseal(keys: RoomKeys, lane: Lane, bytes: Uint8Array): unknown {
  if (bytes.length < 29 || bytes[0] !== VERSION) return null;
  try {
    const plain = gcm(keys.key, bytes.slice(1, 13), about(lane)).decrypt(bytes.slice(13));
    return JSON.parse(decoder.decode(plain));
  } catch {
    return null;
  }
}

/** A short name that stands for something private without saying what it is. */
export function nickname(text: string): string {
  return [...sha256(encoder.encode(text))]
    .slice(0, 10)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
