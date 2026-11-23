/**
 * Catches keyboard mashing ("asddasasdasdsa", "jjjjjj", "qwerty") in post fields, so
 * a recipe has to contain something real. Deliberately loose: it only flags text
 * that can't be words in any language, never short or unusual-but-real text.
 */

const HOME_ROW = new Set("asdfghjkl")
const KEYBOARD_RUNS = ["qwerty", "asdf", "zxcv", "uiop", "hjkl", "1234"]

/** One "word" that is mashing rather than language */
function isMashedWord(word: string): boolean {
  const w = word.toLowerCase().replace(/[^a-z]/g, "")
  if (w.length < 6) return false
  // The same letter 4+ times in a row ("aaaa")
  if (/(.)\1{3,}/.test(w)) return true
  // Long but built from very few letters ("asdasdasd")
  const distinct = new Set(w).size
  if (w.length >= 8 && distinct <= 4) return true
  // Almost all home-row letters ("asdfsdfgh")
  const home = [...w].filter((c) => HOME_ROW.has(c)).length
  if (home / w.length >= 0.9) return true
  // No vowels at all over 6+ letters ("sdfghjk")
  if (!/[aeiouy]/.test(w)) return true
  return KEYBOARD_RUNS.some((run) => w.includes(run))
}

/** True when the text is mostly mashing. Non-Latin text (Chinese, Arabic…) is never flagged. */
export function looksLikeJunk(text: string): boolean {
  const t = text.trim()
  if (!t) return false
  if (/[^\u0000-ɏ\s\p{P}\p{S}\p{N}]/u.test(t)) return false
  const words = t.split(/\s+/).filter((w) => /[a-z]/i.test(w))
  if (!words.length) return false
  // Short mashed words repeated ("sdfg sdfg sdfg"): lots of letters, very few different ones
  const letters = t.toLowerCase().replace(/[^a-z]/g, "")
  if (letters.length >= 10 && new Set(letters).size <= 5) return true
  const mashed = words.filter(isMashedWord).length
  return mashed / words.length >= 0.5
}

/** A real prompt: at least 3 words and not mashing */
export function isRealPrompt(text: string): boolean {
  const t = text.trim()
  // A link to the prompt or project (e.g. a Framer or Lovable share link)
  if (/^https?:\/\/\S+\.\S+$/i.test(t)) return true
  if (/[^\u0000-ɏ\s\p{P}\p{S}\p{N}]/u.test(t)) return t.length >= 10
  return t.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length >= 3 && !looksLikeJunk(t)
}
