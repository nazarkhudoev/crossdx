import { describe, expect, it } from "vitest";
import { canTransitionCase, canTransitionRequest, displayStatus, matchesFilter, nextWizardStep, opinionProgress } from "@/lib/domain/cases";
import { isDicom, modalityName, readDicomSummary, renderDicomThumbnail, shortPersonName } from "@/lib/files/dicom";
import { AnthropicSummarizer, getSummarizer, trySummarize } from "@/lib/summaries";
import { samplePng } from "@/lib/services/reviews";
import { detectFileType } from "@/lib/files/validate";
import { caseQuestionsSchema } from "@/lib/validation";
import { makeDicom, PDF_BYTES } from "../helpers";

describe("request and case status", () => {
  it("moves a request from draft to submitted, then to a case or cancelled", () => {
    expect(canTransitionRequest("draft", "submitted")).toBe(true);
    expect(canTransitionRequest("submitted", "case_created")).toBe(true);
    expect(canTransitionRequest("submitted", "cancelled")).toBe(true);
    expect(canTransitionRequest("draft", "case_created")).toBe(false);
    expect(canTransitionRequest("case_created", "cancelled")).toBe(false);
    expect(canTransitionRequest("cancelled", "submitted")).toBe(false);
  });

  it("moves a case forward one step at a time, with cancelling and refunds as the only exits", () => {
    const path = ["pending_payment", "paid", "preparing_review", "under_review", "report_preparation", "completed"] as const;
    for (let i = 0; i < path.length - 1; i++) expect(canTransitionCase(path[i]!, path[i + 1]!)).toBe(true);
    expect(canTransitionCase("pending_payment", "preparing_review")).toBe(false);
    expect(canTransitionCase("under_review", "completed")).toBe(false);
    expect(canTransitionCase("pending_payment", "cancelled")).toBe(true);
    expect(canTransitionCase("pending_payment", "refunded")).toBe(false);
    for (const s of ["paid", "preparing_review", "under_review", "report_preparation"] as const) {
      expect(canTransitionCase(s, "refunded")).toBe(true);
      expect(canTransitionCase(s, "cancelled")).toBe(false);
    }
    expect(canTransitionCase("completed", "refunded")).toBe(false);
    expect(canTransitionCase("refunded", "paid")).toBe(false);
  });

  it("counts opinions from the specialists taking part", () => {
    expect(opinionProgress([])).toEqual({ submitted: 0, total: 0, allIn: false });
    expect(opinionProgress([{ status: "submitted" }, { status: "reviewing" }])).toEqual({ submitted: 1, total: 2, allIn: false });
    expect(opinionProgress([{ status: "submitted" }, { status: "declined" }])).toEqual({ submitted: 1, total: 1, allIn: true });
    expect(opinionProgress([{ status: "declined" }])).toEqual({ submitted: 0, total: 0, allIn: false });
  });

  it("shows the case's status once there is a case, otherwise the request's", () => {
    expect(displayStatus("draft", null)).toBe("draft");
    expect(displayStatus("submitted", null)).toBe("submitted");
    expect(displayStatus("cancelled", null)).toBe("cancelled");
    expect(displayStatus("case_created", "under_review")).toBe("under_review");
  });

  it("sorts requests and cases into the All, Active and Complete tabs", () => {
    expect(matchesFilter("draft", "all")).toBe(true);
    expect(matchesFilter("draft", "active")).toBe(false);
    expect(matchesFilter("submitted", "active")).toBe(true);
    expect(matchesFilter("pending_payment", "active")).toBe(true);
    expect(matchesFilter("report_preparation", "active")).toBe(true);
    expect(matchesFilter("cancelled", "active")).toBe(false);
    expect(matchesFilter("refunded", "active")).toBe(false);
    expect(matchesFilter("completed", "complete")).toBe(true);
    expect(matchesFilter("refunded", "all")).toBe(true);
  });

  it("resumes an unfinished request at the right step", () => {
    const now = new Date();
    expect(nextWizardStep({ filesConfirmedAt: null, questionsSavedAt: null })).toBe("scans");
    expect(nextWizardStep({ filesConfirmedAt: now, questionsSavedAt: null })).toBe("questions");
    expect(nextWizardStep({ filesConfirmedAt: now, questionsSavedAt: now })).toBe("request");
  });
});

describe("DICOM", () => {
  it("recognises DICOM files and reads the study details", () => {
    const file = makeDicom({ studyUid: "1.2.3", sopUid: "1.2.3.4", modality: "CT", studyDate: "20261212" });
    expect(isDicom(file)).toBe(true);
    expect(isDicom(PDF_BYTES)).toBe(false);
    expect(readDicomSummary(file)).toEqual({
      studyUid: "1.2.3",
      seriesUid: "1.2.3",
      seriesDescription: null,
      seriesNumber: null,
      instanceNumber: null,
      sopInstanceUid: "1.2.3.4",
      modality: "CT",
      studyDate: "2026-12-12",
      description: "Brain MRI",
      patientName: "Shukhrat Nazarkhudoev",
    });
  });

  it("names modalities for patients", () => {
    expect(modalityName("MR")).toBe("MRI");
    expect(modalityName("CT")).toBe("CT");
    expect(modalityName(null)).toBe("Scan");
  });

  it("makes a valid sample PNG for example reports", () => {
    expect(detectFileType(samplePng(16))).toBe("image/png");
  });
});

describe("questions form", () => {
  it("requires a reason and caps question length", () => {
    expect(caseQuestionsSchema.safeParse({ reason: "Second look at my MRI", questions: ["Is surgery needed?", ""] }).success).toBe(true);
    expect(caseQuestionsSchema.safeParse({ reason: " ", questions: [] }).success).toBe(false);
    expect(caseQuestionsSchema.safeParse({ reason: "ok reason", questions: ["x".repeat(1001)] }).success).toBe(false);
  });
});

describe("DICOM series and previews", () => {
  it("reads the series, falling back to the study when a file has none", () => {
    const withSeries = makeDicom({ studyUid: "1.2", sopUid: "1.2.1", seriesUid: "1.2.5", seriesDescription: "Body 1.000", seriesNumber: 3 });
    expect(readDicomSummary(withSeries)).toMatchObject({ seriesUid: "1.2.5", seriesDescription: "Body 1.000", seriesNumber: 3 });
    expect(readDicomSummary(makeDicom({ studyUid: "1.2", sopUid: "1.2.2" }))).toMatchObject({ seriesUid: "1.2", seriesNumber: null });
  });

  it("renders a scaled greyscale preview using the image's window", () => {
    const png = renderDicomThumbnail(makeDicom({ studyUid: "1", sopUid: "2", image: { rows: 400, cols: 200, window: [600, 1000] } }));
    expect(png).not.toBeNull();
    expect(detectFileType(png!)).toBe("image/png");
    const view = Buffer.from(png!);
    // Width and height from the PNG header: scaled so the longer side is 160.
    expect([view.readUInt32BE(16), view.readUInt32BE(20)]).toEqual([80, 160]);
  });

  it("has no preview for files without an image", () => {
    expect(renderDicomThumbnail(makeDicom({ studyUid: "1", sopUid: "2" }))).toBeNull();
    expect(renderDicomThumbnail(PDF_BYTES)).toBeNull();
  });

  it("shortens names the way the upload page shows them", () => {
    expect(shortPersonName("Nodir Chorshanbiev")).toBe("Chorshanbiev N");
    expect(shortPersonName("Madonna")).toBe("Madonna");
    expect(shortPersonName(null)).toBeNull();
  });
});

describe("report summaries", () => {
  it("are off unless a provider is chosen", () => {
    expect(getSummarizer()).toBeNull();
  });

  it("send the document to the Claude API and keep only the text", async () => {
    const calls: { url: string; body: { model: string; messages: { content: { type: string }[] }[] } }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ content: [{ type: "text", text: "A blood test report from October 2026." }] }));
    }) as unknown as typeof fetch;
    const summarizer = new AnthropicSummarizer("key", "claude-haiku-5-5", fakeFetch);
    expect(await summarizer.summarize({ bytes: PDF_BYTES, mimeType: "application/pdf", filename: "a.pdf" })).toBe(
      "A blood test report from October 2026.",
    );
    expect(calls[0]!.url).toBe("https://api.anthropic.com/v1/messages");
    expect(calls[0]!.body.messages[0]!.content[0]!.type).toBe("document");
  });

  it("never fail an upload when the summary does", async () => {
    const broken = { summarize: async () => Promise.reject(new Error("down")) };
    expect(await trySummarize(broken, { bytes: PDF_BYTES, mimeType: "application/pdf", filename: "a.pdf" })).toBeNull();
  });
});
