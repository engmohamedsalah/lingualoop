import type {
  Aspect,
  ExerciseQuestion,
  NewLearningItemInput,
  ParsedNotesResult,
  TeacherPrepSuggestion,
  WritingGrade,
} from "@lingualoop/types";
import { ASPECT_FIELDS } from "@lingualoop/types";

/**
 * Deterministic fallbacks — used whenever the LLM is unavailable. They are
 * deliberately simple but produce valid, typed output so the UI never breaks.
 */

const COMMON_STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "for", "with", "was", "were", "have", "has", "had",
  "this", "that", "these", "those", "from", "into", "about", "their", "there", "they", "them",
  "been", "being", "would", "could", "should", "will", "can", "just", "very", "also", "than",
  "because", "people", "things", "going", "want", "know", "think", "really", "actually", "like",
  "well", "yeah", "dont", "didnt", "doesnt", "isnt", "wasnt", "were", "are", "you", "your",
  "we", "our", "it", "its", "he", "she", "him", "her", "his", "what", "when", "where", "which",
  "who", "how", "why", "not", "no", "yes", "if", "then", "so", "such", "each", "every", "some",
  "any", "more", "most", "other", "than", "too", "very", "much", "many",
]);

function words(text: string): string[] {
  return text.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? [];
}

function cleanWord(w: string): string {
  return w.replace(/^['-]+|['-]+$/g, "");
}

function stripMarkdown(s: string): string {
  return s.replace(/[*_#`]/g, "").replace(/\s+/g, " ").trim();
}

export function parseNotesFallback(rawNotes: string): ParsedNotesResult {
  const text = stripMarkdown(rawNotes);
  const items: NewLearningItemInput[] = [];
  const seen = new Set<string>();
  const freq = new Map<string, number>();
  for (const w of words(text)) {
    const key = cleanWord(w);
    if (!key || COMMON_STOPWORDS.has(key)) continue;
    freq.set(key, (freq.get(key) ?? 0) + 1);
  }

  // 1) grammar signals (past perfect split from present perfect; f3 = the matched sentence)
  const grammarPatterns: Array<{ re: RegExp; name: string }> = [
    { re: /\b(have|has)\s+\w+(ed|en)\b[^.!?]*[.!?]?/gi, name: "Present perfect" },
    { re: /\b(?:have|has)\s+\w+(?:ed|en)\b[^.!?]*\b(since|for)\b[^.!?]*[.!?]?/gi, name: "Present perfect + since/for" },
    { re: /\bhad\s+\w+(?:ed|en)\b[^.!?]*[.!?]?/gi, name: "Past perfect" },
    { re: /\bwill\b|\bgoing to\b/gi, name: "Future forms" },
    { re: /\bif .* would\b/gi, name: "Second conditional" },
    { re: /\bused to\b/gi, name: "Used to" },
  ];
  for (const p of grammarPatterns) {
    const m = p.re.exec(text);
    if (m) {
      const key = `grammar:${p.name}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({
          aspect: "Grammar",
          fields: { f1: p.name, f2: "Noticed in your notes", f3: (m[0] ?? text.slice(0, 140)).trim().slice(0, 140) },
          cefrLevel: "B1",
          skill: "Writing",
        });
      }
    }
  }

  // 2) repeated words -> vocabulary (only words appearing 2+ times, with a real-ish meaning)
  const ranked = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  for (const [word, count] of ranked.slice(0, 6)) {
    const key = `vocab:${word}`;
    if (seen.has(key)) continue;
    if (count < 2) continue;
    seen.add(key);
    items.push({
      aspect: "Vocabulary",
      fields: { f1: word, f2: `a key word in your notes (${count}x)`, f3: "—" },
      cefrLevel: "B1",
      skill: "Reading",
    });
  }

  // 3) quoted phrases -> collocations/idioms
  const quoted = text.match(/"([^"]{3,60})"/g) ?? [];
  for (const q of quoted.slice(0, 3)) {
    const phrase = q.replace(/"/g, "");
    const key = `phrase:${phrase}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      aspect: phrase.split(" ").length >= 2 ? "Collocation" : "Vocabulary",
      fields: { f1: phrase, f2: "quoted in your notes", f3: "—" },
      cefrLevel: "B1",
      skill: "Reading",
    });
  }

  if (items.length === 0) {
    items.push({
      aspect: "Vocabulary",
      fields: { f1: "lesson notes", f2: "add more detail to get richer tags", f3: "—" },
      cefrLevel: "B1",
      skill: "Reading",
    });
  }
  return { items: items.slice(0, 8) };
}

function firstField(item: NewLearningItemInput, id: string): string {
  return item.fields[id]?.trim() ?? "";
}

export function generateExerciseFallback(item: NewLearningItemInput): ExerciseQuestion {
  const head = firstField(item, "f1");
  const meaning = firstField(item, "f2");
  const example = firstField(item, "f3") || `I learned "${head}" today.`;
  const skill = item.skill;

  if (item.aspect === "Grammar") {
    return {
      type: "gapFill",
      skill,
      cefrLevel: item.cefrLevel,
      prompt: `Complete the sentence using "${head}":`,
      answer: head,
      points: 1,
    };
  }

  // gap-fill the head word in the example
  const re = new RegExp(`\\b${escapeRegExp(head)}\\b`, "i");
  const blanks = example.replace(re, "___");
  const distractor = ["something", "everything", "nothing"].filter((d) => d !== head).slice(0, 3);

  return {
    type: "mcq",
    skill,
    cefrLevel: item.cefrLevel,
    prompt: meaning ? `Choose the word that means: "${meaning}"` : "Choose the correct word:",
    options: [head, ...distractor],
    answer: head,
    points: 1,
  };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function gradeWritingFallback(prompt: string, response: string): WritingGrade {
  const clean = response.trim();
  const wordCount = clean ? clean.split(/\s+/).length : 0;
  const sentences = clean ? clean.split(/[.!?]+/).filter((s) => s.trim().length > 0).length : 0;
  const avgSentence = sentences > 0 ? wordCount / sentences : 0;

  const band = Math.min(8, Math.max(2, Math.round(2.5 + wordCount / 60 + Math.min(1, (avgSentence - 10) / 10))));
  const criteria = {
    "Task response": wordCount >= 150 ? 3 : 1,
    Coherence: avgSentence >= 12 ? 3 : 2,
    "Lexical resource": wordCount >= 100 ? 3 : 2,
    Grammar: avgSentence >= 8 && avgSentence <= 25 ? 3 : 2,
  };
  const corrections: string[] = [];
  if (wordCount < 150) corrections.push(`Aim for 150+ words (you wrote ${wordCount}).`);
  if (avgSentence < 10) corrections.push("Sentences are short — link your ideas with connectors.");
  if (!/[.!?]/.test(clean)) corrections.push("Add sentence punctuation.");

  return {
    cefr: band >= 6 ? "B2" : band >= 5 ? "B1" : "A2",
    band,
    criteria,
    feedback: `Estimated band ${band}.0 based on length and structure — an LLM rubric gives a fuller review when configured.`,
    corrections,
  };
}

const TOPIC_BANK: Record<string, { vocab: string[]; grammar: string }> = {
  climate: {
    vocab: ["mitigation", "emissions", "renewable", "sustainable", "carbon footprint"],
    grammar: "Present perfect for recent change",
  },
  work: {
    vocab: ["deadline", "workload", "promotion", "remote work", "work-life balance"],
    grammar: "First conditional",
  },
  travel: {
    vocab: ["itinerary", "commute", "accommodation", "sightseeing", "jet lag"],
    grammar: "Present perfect + since/for",
  },
  health: {
    vocab: ["well-being", "nutrition", "exercise routine", "stress", "lifestyle"],
    grammar: "Second conditional",
  },
};

export function suggestLessonContentFallback(topic: string): TeacherPrepSuggestion {
  const matched = Object.keys(TOPIC_BANK).find((k) => topic.toLowerCase().includes(k));
  if (!matched) {
    // Honest "no starter for this topic" — never force unrelated template content.
    return {
      title: `${capitalize(topic)} — lesson starter`,
      objective: `Build this lesson with your own vocabulary and grammar for "${topic}".`,
      items: [],
      quizTitle: "",
      quizQuestions: [],
    };
  }
  const bank = TOPIC_BANK[matched]!;
  const title = `Exploring ${capitalize(topic)}`;

  const items: NewLearningItemInput[] = bank.vocab.map((v) => ({
    aspect: "Vocabulary",
    fields: { f1: v, f2: `key vocabulary for ${topic}`, f3: `"${v}" is central to this topic.` },
    cefrLevel: "B1",
    skill: "Reading",
  }));
  items.push({
    aspect: "Grammar",
    fields: { f1: bank.grammar, f2: `useful for talking about ${topic}`, f3: "—" },
    cefrLevel: "B1",
    skill: "Writing",
  });

  const topicWord = capitalize(topic);
  const quizQuestions: ExerciseQuestion[] = [
    {
      type: "gapFill",
      skill: "Reading",
      cefrLevel: "B1",
      prompt: `Complete with a word from the lesson:`,
      answer: bank.vocab[0] ?? "topic",
      points: 1,
    },
    {
      type: "mcq",
      skill: "Writing",
      cefrLevel: "B1",
      prompt: `Which word best fits: "${topicWord} is a common ____ topic."`,
      options: ["debate", "example", "practice", "review"],
      answer: "debate",
      points: 1,
    },
  ];

  return {
    title,
    objective: `Learn and use ${bank.vocab.length} key words about ${topic}, plus ${bank.grammar.toLowerCase()}.`,
    items,
    quizTitle: `${topicWord} — Quick Quiz`,
    quizQuestions,
  };
}

function capitalize(s: string): string {
  return s
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(" ");
}
