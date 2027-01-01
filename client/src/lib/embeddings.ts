import { GoogleGenAI } from "@google/genai";

// 768 dimensions: a good size for search, and small enough to store cheaply
export const EMBEDDING_DIMENSIONS = 768;

let _ai: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!_ai) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
    _ai = new GoogleGenAI({ apiKey });
  }
  return _ai;
}

// Turns text into a vector that represents its meaning
export async function embedText(text: string): Promise<number[]> {
  // Strip newlines and cap length, same as tagging, so a long page can't blow up the request
  const clean = text.replace(/[\r\n]+/g, " ").slice(0, 2000).trim();
  if (!clean) throw new Error("nothing to embed");

  const response = await getClient().models.embedContent({
    model: "gemini-embedding-001",
    contents: clean,
    config: { outputDimensionality: EMBEDDING_DIMENSIONS },
  });

  const values = response.embeddings?.[0]?.values;
  if (!values || values.length !== EMBEDDING_DIMENSIONS) {
    throw new Error("unexpected embedding size");
  }
  return values;
}

// Formats a vector the way pgvector expects it, e.g. "[0.1,0.2,...]"
export function toPgVector(values: number[]): string {
  return `[${values.join(",")}]`;
}
