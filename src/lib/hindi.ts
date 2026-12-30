/**
 * The client's page in Hindi. Our own fixed sentences are translated here by hand. Only what was written for one
 * project goes to the AI, and code checks each line. A question that fails stays in English, so nothing wrong is hidden.
 * A tapped answer is always stored as the English option it stands for, so a translation can never change an answer.
 */
import { DECISIONS } from "./decisions";
import { isNegative, VAGUE_TERMS } from "./lexicon";
import type { ClientPage } from "./server/projects";

export type Lines = Record<string, string>;

const FIXED: Lines = {
  "What must people be able to do with this on day one?": "पहले दिन से लोग इससे क्या-क्या कर पाएँ?",
  "Which pages or screens do you need in the first version?": "पहले version में आपको कौन-से पेज चाहिए?",
  "What date must this be ready by, and is that date fixed?": "यह किस तारीख तक तैयार होना चाहिए, और क्या वह तारीख पक्की है?",
  "What budget have you set aside, and is it a fixed limit?": "आपने कितना बजट रखा है, और क्या यह पक्की सीमा है?",
  "Who will write the text and supply the photos?": "लिखने का काम कौन करेगा और फ़ोटो कौन देगा?",
  "We will send both": "दोनों हम भेजेंगे", "You write the text, we approve it": "आप लिखें, हम देखकर मंज़ूरी देंगे", "We send rough notes, you finish them": "हम कच्चे नोट्स भेजेंगे, आप उन्हें पूरा करें",
  "Do you have a logo, brand colours or example sites we should follow?": "क्या आपका कोई लोगो, ब्रांड के रंग या पसंद की कोई वेबसाइट है जिसके हिसाब से हम चलें?",
  "Yes, follow our logo and colours": "हाँ, हमारे लोगो और रंगों के हिसाब से चलें", "No, please suggest a new look": "नहीं, आप नया डिज़ाइन सुझाएँ",
  "Should customers pay online, or in person when they receive the order?": "ग्राहक ऑनलाइन पैसे दें, या ऑर्डर मिलने पर सामने दें?",
  "Online, when they order": "ऑनलाइन, ऑर्डर करते समय", "In person": "सामने आकर", "Both, the customer picks": "दोनों, ग्राहक खुद चुने",
  "Do you already have a web address and hosting, or should we set them up?": "क्या आपके पास वेब पता और होस्टिंग पहले से हैं, या हम इनका इंतज़ाम करें?",
  "We already have both": "दोनों हमारे पास हैं", "Please set them up for us": "आप हमारे लिए इंतज़ाम कर दें",
  "Who will give the final approval?": "आखिरी मंज़ूरी कौन देगा?",
  "I will": "मैं", "Someone above me": "मुझसे ऊपर कोई", "Several of us together": "हम कई लोग मिलकर",
  "How many rounds of changes do you expect to be included?": "आपके हिसाब से कीमत में कितनी बार बदलाव शामिल होने चाहिए?",
  "One round": "एक बार", "Two rounds": "दो बार", "Three rounds": "तीन बार",
  "What needs to be working for you to call this finished?": "क्या-क्या चलने लगे, तब आप काम को पूरा मानेंगे?",
  "Every item on our agreed list": "हमारी तय सूची की हर चीज़", "It is live and working": "यह चालू हो जाए और ठीक चले", "I approve it in writing": "जब मैं लिखकर मंज़ूरी दूँ",
  "Who will use this, and should different people have different access?": "इसका इस्तेमाल कौन करेगा, और क्या अलग-अलग लोगों को अलग अनुमति चाहिए?",
  "Do you need a website that works on phones, or an app from the app stores?": "आपको फ़ोन पर चलने वाली वेबसाइट चाहिए, या app store से मिलने वाला ऐप?",
  "A website that works on phones": "फ़ोन पर चलने वाली वेबसाइट", "An app from the app stores": "app store से मिलने वाला ऐप", "Both of them": "दोनों",
  "Does this need to connect to any system you already use?": "क्या इसे आपके किसी मौजूदा सिस्टम से जोड़ना है?",
  "Roughly how many people do you expect to use this each day?": "अंदाज़े से रोज़ कितने लोग इसका इस्तेमाल करेंगे?",
  "Under 100": "100 से कम", "100 to 1,000": "100 से 1,000", "More than 1,000": "1,000 से ज़्यादा",
  "Will this hold personal or sensitive information, and must you follow specific rules?": "क्या इसमें लोगों की निजी जानकारी रहेगी, और क्या आपको कोई खास नियम मानने हैं?",
  "After launch, would you like to update it yourself?": "चालू होने के बाद, क्या आप इसे खुद अपडेट करना चाहेंगे?",
  "Yes, we will update it": "हाँ, हम खुद अपडेट करेंगे", "No, you do it for us": "नहीं, हमारे लिए आप करें",

  "The work is finished when every item in the agreed brief works.": "जब तय सूची की हर चीज़ चलने लगे, तब काम पूरा माना जाएगा।",
  "It is a website that also works well on phones.": "यह एक वेबसाइट है जो फ़ोन पर भी अच्छे से चलती है।",
  "You personally give the final approval.": "आखिरी मंज़ूरी आप खुद देंगे।",
  "Two rounds of changes are included.": "कीमत में दो बार बदलाव शामिल हैं।",
  "We set up the hosting, and you own and pay for the account.": "होस्टिंग हम लगाएँगे, लेकिन account आपका होगा और उसका पैसा आप देंगे।",
  "You can edit the content yourself after launch.": "चालू होने के बाद आप सामग्री खुद बदल सकते हैं।",

  "Someone cancels the day before. Do they get their money back?": "कोई एक दिन पहले रद्द कर देता है। क्या उसे पैसे वापस मिलेंगे?",
  "Yes, all of it": "हाँ, पूरे", "They can move the date": "वे तारीख बदल सकते हैं", "No money back": "पैसे वापस नहीं",
  "Something is sold out or fully booked. What should people see?": "कोई चीज़ बिक चुकी है या पूरी बुक है। लोगों को क्या दिखे?",
  "Hide it": "उसे छिपा दें", "Show it as sold out": "\"बिक चुका है\" दिखाएँ", "Let them join a waiting list": "प्रतीक्षा सूची में नाम लिखने दें",
  "Something needs updating every week. Who does that?": "हर हफ़्ते कुछ अपडेट करना पड़ता है। यह कौन करेगा?",
  "We will": "हम", "You do it for a fee": "आप करें, फ़ीस लेकर",
  "A new person needs access. Who lets them in?": "किसी नए व्यक्ति को अंदर आने की अनुमति चाहिए। अनुमति कौन देगा?",
  "Anyone can join": "कोई भी जुड़ सकता है", "We approve each person": "हर व्यक्ति को हम मंज़ूरी देंगे",
  "Someone prefers to phone. How is their request recorded?": "कोई फ़ोन करना पसंद करता है। उसकी माँग कैसे दर्ज होगी?",
  "We add it ourselves": "हम खुद दर्ज करेंगे", "Phone requests stay separate": "फ़ोन वाली माँगें अलग रहेंगी",
  "The new version goes live. What happens to what you have now?": "नया version चालू हो जाता है। जो अभी आपके पास है, उसका क्या होगा?",
  "Move everything across": "सब कुछ नए में ले आएँ", "Start fresh": "नए सिरे से शुरू करें",

  "A firm limit": "पक्की सीमा", "Some room either way": "थोड़ा ऊपर-नीचे चलेगा", "A first guess": "अभी बस अंदाज़ा है",
  "Clean and minimal": "साफ़ और सादा", "Bold and colourful": "गहरा और रंगीन", "Like a specific brand": "किसी खास ब्रांड जैसा",
};
/** Our questions that hold the client's own words, which stay exactly as they were written. */
const AROUND: [RegExp, (quote: string) => string][] = [
  [/^You wrote “([^”]+)”\. Is that a firm limit, or is there some room\?$/, (q) => `आपने “${q}” लिखा था। क्या यह पक्की सीमा है, या थोड़ा ऊपर-नीचे चलेगा?`],
  [/^You wrote “([^”]+)”\. Roughly how many\?$/, (q) => `आपने “${q}” लिखा था। अंदाज़े से कितने?`],
];
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
export function fixedHindi(text: string): string | null {
  const t = clean(text);
  if (Object.hasOwn(FIXED, t)) return FIXED[t];
  for (const [is, say] of AROUND) { const m = is.exec(t); if (m) return say(m[1]); }
  return null;
}
/** Used by a test: every line here must still exist in the app, so an edit elsewhere cannot leave an old translation behind. */
export const fixedLines = () => Object.keys(FIXED);
export const knownLines = () => new Set([...DECISIONS.flatMap((d) => [d.question, ...(d.choices ?? []), ...d.options.map((o) => o.assume)]), ...VAGUE_TERMS.flatMap((v) => [v.question, ...v.meanings])]);

const numbers = (s: string) => (s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).match(/\d[\d.,:]*\d|\d/g) ?? []).map((n) => n.replace(/,/g, "")).sort().join(" ");
const quotes = (s: string) => [...s.matchAll(/“([^”]+)”/g)].map((m) => m[1]);
const UN = /\b(?:un(?!til|der|less|it|ique|ion)\w{3,}|in(?:valid|complete|correct)|impossible|missing|refus\w*|reject\w*|sold out|out of stock)\b/i;
/** What code can hold a translation to. It cannot judge style, so the user and the client both see the English as well. */
export function fitsHindi(en: string, hi: string): boolean {
  const h = clean(hi), e = clean(en);
  if (!/[\u0904-\u0939]/.test(h) || h.length > e.length * 3 + 40 || h.length > 900) return false;
  if (/https?:|www\.|[<>{}]/i.test(h) && !/https?:|www\.|[<>{}]/i.test(e)) return false;
  if (numbers(e) !== numbers(h)) return false;
  if (quotes(e).some((q) => !h.includes(q))) return false;
  // A lost "not" is always wrong. An added one is fine only for words such as "unavailable".
  if (isNegative(e) ? !isNegative(h) : isNegative(h) && !UN.test(e)) return false;
  // A question has to stay a question.
  return e.endsWith("?") === h.endsWith("?");
}

type Asked = Pick<ClientPage, "questions" | "assumptions">;
/** The client's own words are never translated, for example the two sides of a contradiction. */
const own = (q: Asked["questions"][number], quoted: string[]) => (quoted.includes(q.id) ? [] : q.options);
/** What is not one of our fixed sentences, each line once. */
export const linesToTranslate = (p: Asked, quoted: string[]) =>
  [...new Set([...p.questions.flatMap((q) => [q.text, ...own(q, quoted)]), ...p.assumptions.map((a) => a.text)].map(clean))].filter((t) => t && !fixedHindi(t));

/** A question is shown in Hindi only when all of it passed. Half of it in another language would only confuse. */
export function hindiPage(p: Asked, quoted: string[], ai: Lines): { lines: Lines; left: number } {
  const say = (t: string) => fixedHindi(t) ?? (Object.hasOwn(ai, clean(t)) && fitsHindi(t, ai[clean(t)]) ? clean(ai[clean(t)]) : null);
  const lines: Lines = {};
  let left = 0;
  const add = (texts: string[], options: number) => {
    const got = texts.map(say);
    // Two answers that read the same in Hindi could not be told apart.
    if (got.some((x) => !x) || (options > 0 && new Set(got.slice(-options)).size !== options)) { left++; return; }
    texts.forEach((t, i) => { lines[t] = got[i]!; });
  };
  p.questions.forEach((q) => { const o = own(q, quoted); add([q.text, ...o], o.length); });
  p.assumptions.forEach((a) => add([a.text], 0));
  return { lines, left };
}

/* ---------- The words of the page itself ---------- */

const en = {
  heading: (from: string, n: number, checks: number) => `${from ? `${from} has` : "You have"} ${n === 1 ? "one quick question" : n ? `${n} quick questions` : checks === 1 ? "one point to check" : "a few points to check"}`,
  about: ["About ", ". Tap an answer or write your own. Skip anything you like, and “Not sure yet” is a fine answer."],
  atEnd: (n: number) => ` At the end ${n === 1 ? "is one yes or no check" : `are ${n} yes or no checks`}.`,
  wrote: "You wrote:", other: "Something else", unsure: "Not sure yet", ownWords: "Write it in your own words", answerTo: (q: string) => `Your answer to: ${q}`, question: (n: number, q: string) => `Question ${n}: ${q}`,
  right: "Is this right?", rightIntro: "This is how we would normally do it. Change anything that does not fit.", yes: "Yes, that is fine", no: "No, change it", refused: "No, this needs to change",
  instead: (t: string) => `What should it be instead of: ${t}`, insteadHint: "What should it be instead? You can also leave this empty.",
  extra: "Anything else, or anything that changed?", optional: "Optional", progress: (done: number, total: number) => `${done} of ${total} answered`, send: "Send answers", sending: "Sending",
  empty: (n: number) => `Question ${n}: you picked “Something else”. Please write your answer, or pick another one.`, none: "Please answer at least one question first.", failed: "Something went wrong. Please try again.",
  thanks: "Thank you. Your answers are in.", seen: (from: string) => `${from || "The person who sent this"} can see them now. If you want to change something, just write to them.`, answered: "What you answered", assumed: (t: string) => `We assumed: ${t}`, more: "Anything else",
  unclear: "Is something not clear?", contact: (from: string) => `Contact ${from || "the sender"} on WhatsApp`,
  errors: {} as Record<string, string>,
};
export type Words = typeof en;
const hi: Words = {
  heading: (from, n, checks) => { const what = n === 1 ? "एक छोटा सवाल" : n ? `${n} छोटे सवाल` : checks === 1 ? "जाँचने के लिए एक बात" : "जाँचने के लिए कुछ बातें"; return from ? `${from} की ओर से ${what}` : `आपके लिए ${what}`; },
  about: ["यह ", " के बारे में है। किसी जवाब पर टैप करें, या अपने शब्दों में हिन्दी, Hinglish या English में लिखें। जो चाहें छोड़ दें। “अभी तय नहीं” भी ठीक जवाब है।"],
  atEnd: (n) => (n === 1 ? " आखिर में हाँ या नहीं वाली एक बात है।" : ` आखिर में हाँ या नहीं वाली ${n} बातें हैं।`),
  wrote: "आपने लिखा था:", other: "कुछ और", unsure: "अभी तय नहीं", ownWords: "अपने शब्दों में लिखें", answerTo: (q) => `आपका जवाब: ${q}`, question: (n, q) => `सवाल ${n}: ${q}`,
  right: "क्या यह सही है?", rightIntro: "हम आमतौर पर ऐसे ही करते हैं। जो ठीक न लगे, उसे बदल दें।", yes: "हाँ, यह ठीक है", no: "नहीं, इसे बदलें", refused: "नहीं, इसे बदलना है",
  instead: (t) => `इसकी जगह क्या होना चाहिए: ${t}`, insteadHint: "इसकी जगह क्या होना चाहिए? इसे खाली भी छोड़ सकते हैं।",
  extra: "कुछ और कहना है, या कुछ बदला है?", optional: "ज़रूरी नहीं", progress: (done, total) => `${total} में से ${done} जवाब दिए`, send: "जवाब भेजें", sending: "भेज रहे हैं",
  empty: (n) => `सवाल ${n}: आपने “कुछ और” चुना है। कृपया अपना जवाब लिखें, या दूसरा जवाब चुनें।`, none: "पहले कम से कम एक सवाल का जवाब दें।", failed: "कुछ गड़बड़ हो गई। कृपया फिर से कोशिश करें।",
  thanks: "धन्यवाद। आपके जवाब मिल गए।", seen: (from) => `${from || "भेजने वाले"} अब इन्हें देख सकते हैं। कुछ बदलना हो, तो उन्हें सीधे लिख दें।`, answered: "आपके जवाब", assumed: (t) => `हमने माना था: ${t}`, more: "और कुछ",
  unclear: "कुछ समझ नहीं आया?", contact: (from) => `WhatsApp पर ${from || "भेजने वाले"} से पूछें`,
  errors: { gone: "यह लिंक अब बंद है। भेजने वाले से नया लिंक माँगें।", answered: "इन सवालों के जवाब पहले ही दिए जा चुके हैं।", too_many: "थोड़ी देर में बहुत ज़्यादा कोशिशें हुईं। कुछ मिनट बाद फिर कोशिश करें।", offline: "सर्वर से संपर्क नहीं हो पाया। अपना इंटरनेट देखें और फिर कोशिश करें।" },
};
export type Lang = "en" | "hi";
export const WORDS: Record<Lang, Words> = { en, hi };
