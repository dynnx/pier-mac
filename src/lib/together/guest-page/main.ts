import { TogetherClient } from "../client";
import type { SyncState } from "../protocol";
import { isSimpleCode, showCode } from "../simple/code";
import { anchorFromState, expectedPosition } from "../timeline";

// The page for a friend without Harbor: who is in the room, what is on, where it is, and the chat.
// It plays nothing. The same room client as Harbor's own, so it needs no server of its own.

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const form = el<HTMLFormElement>("join");
const codeField = el<HTMLInputElement>("code");
const nameField = el<HTMLInputElement>("name");
const go = el<HTMLButtonElement>("go");
const textField = el<HTMLInputElement>("text");

let client: TogetherClient | null = null;
let on: SyncState | null = null;
let myId = "";

const clean = (text: string) => text.replace(/[\s-]/g, "").toUpperCase();
codeField.value = showCode(clean(decodeURIComponent(location.hash.slice(1))).slice(0, 8));
(codeField.value ? nameField : codeField).focus();

function problem(text: string | null): void {
  el("problem").textContent = text ?? "";
  el("problem").hidden = !text;
}

function time(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

function showTime(): void {
  const state = on?.mediaId ? on : null;
  el("title").textContent = state ? (state.mediaTitle ?? "") : "Nothing is playing yet";
  const ep = state?.episode;
  el("episode").textContent = ep
    ? `Season ${ep.season}, Episode ${ep.episode}${ep.name ? `: ${ep.name}` : ""}`
    : "";
  el("clock").textContent = state ? time(expectedPosition(anchorFromState(state), Date.now())) : "";
  el("hint").textContent = !state
    ? "You will see it here when your friend picks something."
    : state.playing && !state.buffering
      ? "Open it in your own app and match this time."
      : "Paused";
}
setInterval(showTime, 250);

function people(): void {
  const snapshot = client?.getSnapshot();
  el("people").replaceChildren(
    ...(snapshot?.participants ?? []).map((p) => {
      const row = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = p.name;
      const role = document.createElement("span");
      role.className = "soft";
      role.textContent = [p.id === myId && "You", p.id === snapshot?.hostClientId && "Host"]
        .filter(Boolean)
        .join(", ");
      row.append(name, role);
      return row;
    }),
  );
}

function stop(message: string | null): void {
  client?.leave();
  client = null;
  on = null;
  go.disabled = false;
  go.textContent = message ? "Try again" : "Join";
  form.hidden = false;
  el("room").hidden = true;
  problem(message);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const code = clean(codeField.value);
  if (!isSimpleCode(code)) {
    problem("A code has eight letters and numbers, like ABCD-EFGH.");
    return;
  }
  problem(null);
  go.disabled = true;
  go.textContent = "Looking for the room…";
  const name = nameField.value.trim() || `Guest ${1000 + Math.floor(Math.random() * 9000)}`;
  myId = [...crypto.getRandomValues(new Uint8Array(12))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const room = new TogetherClient("", myId, name);
  client = room;
  el<HTMLAnchorElement>("open").href = `harbor://together?code=${showCode(code)}`;
  room.on((e) => {
    if (client !== room) return;
    if (e.kind === "incoming-state") {
      on = e.state;
      // Nothing loads here, so nobody has to wait for this page.
      room.sendStatus("ready");
    } else if (e.kind === "invite") room.markReady(true);
    else if (e.kind === "chat") {
      const line = document.createElement("p");
      const who = document.createElement("b");
      who.textContent = `${e.name}: `;
      line.append(who, e.text);
      el("chat").append(line);
      el("chat").scrollTop = el("chat").scrollHeight;
    } else if (e.kind === "snapshot") {
      if (e.snapshot.state === "error") {
        stop(e.snapshot.lastError);
        return;
      }
      if (e.snapshot.state === "joined" && el("room").hidden) {
        form.hidden = true;
        el("room").hidden = false;
        room.markReady(true);
      }
      people();
    }
  });
  room.join(code);
});

el<HTMLFormElement>("say").addEventListener("submit", (event) => {
  event.preventDefault();
  if (textField.value.trim()) client?.sendChat(textField.value);
  textField.value = "";
});
el("leave").addEventListener("click", () => stop(null));
addEventListener("pagehide", () => client?.leave());
