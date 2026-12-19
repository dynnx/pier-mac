/** Guesses the language of a piece of text by its letters and its most common words. */

type Found = { isReliable: boolean; languages: { language: string; percentage: number }[] };

const COMMON: Record<string, string> = {
  en: "the and you is to of that it what this have with for not are was your don't i'm it's we",
  es: "que de no la el es en lo un por qué me una los se con para está pero yo muy las como",
  fr: "je de est pas le vous la tu que un il et les ne une des ça pour dans mais c'est qui nous on",
  de: "ich sie das ist du nicht die und es der wir was zu ein er in mir mit ja wie den auf mich eine",
  it: "che di non è la il un per sono mi ho ma lo cosa ti una si con come questo le gli del",
  pt: "que não de o eu é você um para uma isso se por com está bem meu mas ele ela os muito",
  nl: "ik je het de is dat een niet en van we wat in ze hij op te zijn er maar met die voor",
  sv: "jag det är du inte att en och har vi på i för som han vad med ett om ska den",
  da: "jeg det er du ikke at en og har vi på til for som han hvad med et om skal den",
  no: "jeg det er du ikke å en og har vi på til for som han hva med et om skal den noe",
  fi: "on ja ei se että en hän minä sinä mitä oli mutta olen nyt niin kun ole tämä jos",
  pl: "nie to się w na i że jest z co jak do tak mnie ja za ale mi tego czy ty",
  cs: "se to je na že v co si a jsem tak ne jak mi pro ale jsi už by když",
  ro: "nu să și de în o este ce la cu mai că un am pe asta te mă din pentru",
  hu: "a az nem és hogy egy van ez is meg de mi csak azt vagyok kell ha igen",
  tr: "bir bu ve ne için da ben çok sen mi var ama o de değil evet daha gibi",
  id: "yang aku tidak kau ini itu dan di ada kita saya akan apa untuk dengan dia kami",
  vi: "tôi không là anh có của và em một cô được cho với đi đó chúng người gì này",
};
const WORDS = Object.entries(COMMON).map(([language, list]) => [language, new Set(list.split(" "))] as const);

const SCRIPTS: [string, RegExp][] = [
  ["ja", /[\u3040-\u30ff]/g],
  ["ko", /[\u1100-\u11ff\uac00-\ud7af]/g],
  ["zh", /[\u3400-\u9fff]/g],
  ["ru", /[\u0400-\u04ff]/g],
  ["el", /[\u0370-\u03ff]/g],
  ["ar", /[\u0600-\u06ff]/g],
  ["he", /[\u0590-\u05ff]/g],
  ["th", /[\u0e00-\u0e7f]/g],
  ["hi", /[\u0900-\u097f]/g],
];
const SIMPLE = /[们这说没时过还会对开关见长门问间东车马鸟鱼语请谁让认识话谢钱错]/g;
const TRADITIONAL = /[們這說沒時過還會對開關見長門問間東車馬鳥魚語請誰讓認識話謝錢錯]/g;

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;
const answer = (language: string, share: number, isReliable: boolean): Found => ({
  isReliable,
  languages: [{ language, percentage: Math.round(share * 100) }],
});

export function detectByText(text: string): Found {
  const letters = count(text, /\p{L}/gu);
  if (letters < 2) return { isReliable: false, languages: [] };
  const found = SCRIPTS.map(([language, pattern]) => [language, count(text, pattern)] as const);
  const amount = Object.fromEntries(found);
  // Japanese is written with Chinese characters as well, but hardly ever without its own.
  if (amount.ja > (amount.ja + amount.zh) * 0.1) return answer("ja", (amount.ja + amount.zh) / letters, letters >= 4);
  const [script, most] = found.reduce((a, b) => (b[1] > a[1] ? b : a));
  if (most > letters * 0.5) {
    const sure = letters >= 4;
    if (script === "zh") return answer(count(text, TRADITIONAL) > count(text, SIMPLE) ? "zh-TW" : "zh-CN", most / letters, sure);
    if (script === "ru") return answer(/[іїєґ]/i.test(text) ? "uk" : "ru", most / letters, sure);
    if (script === "ar") return answer(/[پچژگ]/.test(text) ? "fa" : "ar", most / letters, sure);
    return answer(script, most / letters, sure);
  }
  const words = text.toLowerCase().replaceAll("’", "'").match(/[\p{L}']+/gu) ?? [];
  const scores = WORDS.map(([language, common]) => [language, words.filter((w) => common.has(w)).length] as const).sort((a, b) => b[1] - a[1]);
  const [[best, score], [, next]] = scores;
  if (!score) return { isReliable: false, languages: [] };
  return answer(best, score / (score + next), words.length >= 4 && score >= 2 && score > next * 1.25);
}
