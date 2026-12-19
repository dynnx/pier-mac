import assert from "node:assert/strict";
import { test } from "node:test";
import { changeOf, ServerSublingStorage, type SublingCalls, type SublingChange } from "../src/lib/server/subling-storage";
import { detectByText } from "../src/lib/subling/detect";

const items = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  },
});

/** Answers like server/src/subling.js, for one profile's words. */
function server() {
  let rev = 0;
  const words: Record<string, Record<string, unknown>> = {};
  const saves: SublingChange[][] = [];
  const state = { down: false, saves, words };
  const answer = (since: number) => ({
    rev,
    groups: rev > since && rev ? [{ area: "local" as const, group: "w:fr", text: JSON.stringify(words) }] : [],
  });
  const calls: SublingCalls = {
    load: async (_p, since) => answer(since),
    save: async (_p, since, changes) => {
      if (state.down) throw new Error("away");
      const others = answer(since).groups.length > 0;
      saves.push(changes);
      for (const c of changes)
        if ("set" in c) {
          words[c.key] = { ...words[c.key], ...c.set };
          for (const field of c.drop) delete words[c.key][field];
        } else words[c.key] = c.value as Record<string, unknown>;
      rev += 1;
      return others ? answer(0) : { rev, groups: [] };
    },
  };
  return { calls, state };
}
const noCache = { all: async () => new Map<string, string>([["gl2:a", '"b"']]), put: () => {} };
const page = (calls: SublingCalls) => new ServerSublingStorage(() => {}, calls, noCache);
const wordsOf = (s: ServerSublingStorage) => JSON.parse(s.read("local", ["w:fr"]))["w:fr"];

test("only what changed is sent", () => {
  assert.equal(changeOf("local", "a", "1", "1"), null);
  assert.deepEqual(changeOf("local", "w:fr", '{"a":1,"b":2}', '{"b":3,"c":4}'), {
    area: "local", key: "w:fr", set: { b: 3, c: 4 }, drop: ["a"],
  });
  assert.deepEqual(changeOf("local", "list", "[1]", "[1,2]"), { area: "local", key: "list", value: [1, 2] });
  assert.deepEqual(changeOf("local", "x", "1", undefined), { area: "local", key: "x", value: null });
});

test("two pages keep each other's words, also a list that was read before the news", async () => {
  const { calls, state } = server();
  const [one, two] = [page(calls), page(calls)];
  await Promise.all([one.ready(), two.ready()]);
  one.write("local", { "w:fr": '{"chat":1}', "wt:fr": '{"chat":10}' });
  two.write("local", { "w:fr": '{"chien":1}', "wt:fr": '{"chien":20}' });
  await one.flush();
  await two.flush();
  assert.deepEqual(wordsOf(two), { chat: 1, chien: 1 });
  // This page's Subling had only seen its own word when it wrote the next one.
  two.write("local", { "w:fr": '{"chien":1,"pain":1}' });
  await two.flush();
  await one.news();
  assert.deepEqual(wordsOf(one), { chat: 1, chien: 1, pain: 1 });
  assert.deepEqual(state.words["w:fr"], { chat: 1, chien: 1, pain: 1 });
});

test("words wait when the server is away, and answers from sites stay in the browser", async () => {
  const { calls, state } = server();
  const one = page(calls);
  await one.ready();
  assert.deepEqual(JSON.parse(one.read("local", ["gl2:a"])), { "gl2:a": "b" });
  state.down = true;
  one.write("local", { "w:fr": '{"chat":1}', "gl2:x": '"y"' });
  await one.flush();
  state.down = false;
  await one.flush();
  assert.deepEqual(state.words["w:fr"], { chat: 1 });
  assert.ok(!JSON.stringify(state.saves).includes("gl2:"));
});

test("words of the earlier version move to the server", async () => {
  const { calls, state } = server();
  items.set("harbor.subling.storage", JSON.stringify({ local: { "w:fr": '{"vieux":2}' }, sync: {} }));
  await page(calls).ready();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(state.words["w:fr"], { vieux: 2 });
  assert.equal(items.has("harbor.subling.storage"), false);
});

test("another profile has its own words", async () => {
  const asked: string[] = [];
  items.set("harbor.profiles.v1", '{"activeId":"a"}');
  const one = page({ load: async (p) => (asked.push(p), { rev: 0, groups: [] }), save: async () => ({ rev: 1, groups: [] }) });
  await one.ready();
  one.write("local", { "w:fr": '{"chat":1}' });
  assert.equal(await one.profileChanged(), false);
  items.set("harbor.profiles.v1", '{"activeId":"b"}');
  assert.equal(await one.profileChanged(), true);
  await one.ready();
  assert.deepEqual(asked, ["a", "b"]);
  assert.equal(wordsOf(one), undefined);
});

test("the language of a line", () => {
  const is = (text: string) => detectByText(text).languages[0]?.language;
  assert.equal(is("我们还没有时间说话"), "zh-CN");
  assert.equal(is("我們還沒有時間說話"), "zh-TW");
  assert.equal(is("今日はとても寒いですね"), "ja");
  assert.equal(is("오늘 날씨가 좋네요"), "ko");
  assert.equal(is("Я не знаю, что это такое"), "ru");
  assert.equal(is("Je ne sais pas ce que vous voulez dire dans la maison"), "fr");
  assert.equal(is("No sé qué quieres decir, pero está muy bien"), "es");
  assert.equal(is("I don't know what you are doing with that"), "en");
  assert.equal(is("Ich weiß nicht, was du mit dem Auto machst und wie"), "de");
  assert.equal(detectByText("123 ...").isReliable, false);
});
