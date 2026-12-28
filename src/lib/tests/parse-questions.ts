export type ParsedQuestion = { text: string; options: string[]; correct: number | null; explanation: string };

const QUESTION = /^\s*(?:q(?:uestion)?\s*\.?\s*)?(\d{1,3})\s*[.):]\s*(.*)$/i;
const OPTION = /^\s*(\*?)\s*(?:[([]\s*([a-e])\s*[)\]]|([a-e])\s*[).:])\s*(.*)$/i;
const NEXT_OPTION = /\s+(?=\*?\s*(?:[([]\s*[b-e]\s*[)\]]|[b-e]\s*[).])\s*\S)/i;
const ANSWER = /^\s*(?:correct\s+)?(?:ans(?:wer)?|key)\s*(?:is\s*)?[:.)=-]*\s*[([]?\s*([a-e])\b/i;
const EXPLANATION = /^\s*(?:explanation|solution|reason|sol)\s*[:.-]\s*(.*)$/i;
const KEY_HEADING = /^\s*(?:answer\s*key|answers|key)\s*:?\s*(.*)$/i;

const letter = (s: string) => s.toLowerCase().charCodeAt(0) - 97;

/**
 * Reads multiple-choice questions from pasted text:
 *   1. Question   A) ...  B) ...   Answer: B   Explanation: ...
 * Options may share a line, a * marks the right one, and an "Answer key" may come at the end.
 */
export function parseQuestions(input: string): ParsedQuestion[] {
  const out: (ParsedQuestion & { n: number })[] = [];
  let cur: (ParsedQuestion & { n: number }) | null = null;
  let part: "text" | "option" | "explanation" = "text";
  let inKey = false;

  const readKey = (line: string) => {
    for (const m of line.matchAll(/(\d{1,3})\s*[-.):=]?\s*[([]?\s*([a-e])\b[)\]]?/gi)) {
      const q = out.find((x) => x.n === Number(m[1]));
      if (q && letter(m[2]) < q.options.length) q.correct = letter(m[2]);
    }
  };

  for (const line of input.replace(/\r/g, "").replace(/\u00a0/g, " ").split("\n")) {
    if (!line.trim()) continue;
    if (inKey) {
      readKey(line);
      continue;
    }
    const heading = out.length > 0 && !ANSWER.test(line) ? KEY_HEADING.exec(line) : null;
    if (heading && (!heading[1] || /^\s*\d/.test(heading[1]))) {
      inKey = true;
      readKey(heading[1]);
      continue;
    }
    const q = QUESTION.exec(line);
    // Numbers must run in order, so "2. " inside a question's own text does not start a new one.
    if (q && (!cur || (Number(q[1]) === cur.n + 1 && cur.options.length > 0))) {
      cur = { n: Number(q[1]), text: q[2].trim(), options: [], correct: null, explanation: "" };
      out.push(cur);
      part = "text";
      continue;
    }
    if (!cur) continue;
    const ans = ANSWER.exec(line);
    if (ans && cur.options.length) {
      cur.correct = letter(ans[1]);
      continue;
    }
    const exp = EXPLANATION.exec(line);
    if (exp && cur.options.length) {
      cur.explanation = exp[1].trim();
      part = "explanation";
      continue;
    }
    const first = OPTION.exec(line);
    if (first && letter(first[2] ?? first[3]) === cur.options.length) {
      for (const piece of line.split(NEXT_OPTION)) {
        const o = OPTION.exec(piece);
        if (o && letter(o[2] ?? o[3]) === cur.options.length) {
          if (o[1]) cur.correct = cur.options.length;
          cur.options.push(o[4].trim());
        } else cur.options[cur.options.length - 1] += ` ${piece.trim()}`;
      }
      part = "option";
      continue;
    }
    const more = line.trim();
    if (part === "explanation") cur.explanation = `${cur.explanation} ${more}`.trim();
    else if (part === "option") cur.options[cur.options.length - 1] = `${cur.options[cur.options.length - 1]} ${more}`.trim();
    else cur.text = `${cur.text}\n${more}`.trim();
  }
  return out.map(({ text, options, correct, explanation }) => ({ text, options, explanation, correct: correct !== null && correct < options.length ? correct : null }));
}

/** Why a question cannot be added yet, or null when it is ready. */
export function questionProblem(q: ParsedQuestion): string | null {
  if (q.text.length < 3) return "No question text";
  if (q.options.length < 2 || q.options.some((o) => !o)) return "Needs at least 2 options";
  if (q.correct === null) return "Choose the right answer";
  return null;
}
