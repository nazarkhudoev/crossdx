import { logger } from "@/lib/logger";

/**
 * Short plain-language descriptions of uploaded reports.
 *
 * Off by default: summarising means sending the patient's document to an AI
 * provider, so it only runs when SUMMARY_PROVIDER is set on purpose.
 */
export interface DocumentSummarizer {
  summarize(input: { bytes: Uint8Array; mimeType: string; filename: string }): Promise<string | null>;
}

const PROMPT =
  "This is a medical document a patient uploaded for a second opinion. In at most two short sentences, " +
  "say what kind of document it is and what it covers (for example the test, scan or visit, and its date if shown). " +
  "Describe; do not diagnose, interpret results or give advice. Reply with the sentences only.";

const SUMMARY_TIMEOUT_MS = 30_000;

/** Uses the Claude API (https://docs.claude.com). Needs ANTHROPIC_API_KEY. */
export class AnthropicSummarizer implements DocumentSummarizer {
  constructor(
    private readonly apiKey: string,
    private readonly model = "claude-haiku-5-5",
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async summarize({ bytes, mimeType }: { bytes: Uint8Array; mimeType: string; filename: string }): Promise<string | null> {
    const data = Buffer.from(bytes).toString("base64");
    const source =
      mimeType === "application/pdf"
        ? { type: "document", source: { type: "base64", media_type: mimeType, data } }
        : { type: "image", source: { type: "base64", media_type: mimeType, data } };
    const response = await this.fetcher("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": this.apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: this.model, max_tokens: 200, messages: [{ role: "user", content: [source, { type: "text", text: PROMPT }] }] }),
      signal: AbortSignal.timeout(SUMMARY_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Summary request failed with status ${response.status}`);
    const body = (await response.json()) as { content?: { type: string; text?: string }[] };
    const text = body.content?.filter((part) => part.type === "text").map((part) => part.text ?? "").join(" ").trim();
    return text ? text.slice(0, 600) : null;
  }
}

/** The configured summarizer, or null when summaries are off. */
export function getSummarizer(): DocumentSummarizer | null {
  const provider = process.env.SUMMARY_PROVIDER ?? "none";
  if (provider === "none") return null;
  if (provider === "anthropic") {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) {
      logger.warn("SUMMARY_PROVIDER=anthropic but ANTHROPIC_API_KEY is not set; summaries are off");
      return null;
    }
    return new AnthropicSummarizer(key, process.env.SUMMARY_MODEL || undefined);
  }
  logger.warn(`Unknown SUMMARY_PROVIDER "${provider}"; summaries are off`);
  return null;
}

/** Never lets a summary failure affect the upload itself. */
export async function trySummarize(
  summarizer: DocumentSummarizer | null,
  input: { bytes: Uint8Array; mimeType: string; filename: string },
): Promise<string | null> {
  if (!summarizer) return null;
  try {
    return await summarizer.summarize(input);
  } catch (error) {
    logger.warn("report summary failed", { filename: input.filename, error: String(error) });
    return null;
  }
}
