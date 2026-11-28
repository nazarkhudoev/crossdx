import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { caseEvent, invoice, medicalRecord, payment, requestScanFile } from "@/lib/db/schema";
import { TestPaymentProvider } from "@/lib/payments/test-provider";
import {
  getCaseForPatient,
  getOpinionImageForPatient,
  getScanThumbnailForPatient,
  listCaseOpinions,
  listCases,
  listCasesForRecord,
  listExpertQuestions,
} from "@/lib/queries/cases";
import {
  addAssignment,
  answerExpertQuestion,
  askPatient,
  cancelCase,
  cancelRequest,
  chooseSpecialists,
  declineAssignment,
  publishFinalReport,
  saveFinalReport,
  startAssignment,
  startReview,
  submitOpinion,
} from "@/lib/services/case-workflow";
import {
  addRequestReport,
  addScanFile,
  confirmRequestFiles,
  createRequest,
  removeRequestReport,
  removeScan,
  saveRequestQuestions,
  submitRequest,
} from "@/lib/services/requests";
import { DomainError, NotFoundError } from "@/lib/services/errors";
import { payInvoice } from "@/lib/services/invoices";
import { listUnreadNotifications } from "@/lib/services/notifications";
import { createExampleOpinions } from "@/lib/services/reviews";
import { addExpert, getTeamItem, listTeamWork } from "@/lib/services/team";
import type { SmsSender } from "@/lib/sms";
import { createUser, makeDicom, MemoryStorage, PDF_BYTES, resetDatabase } from "../helpers";

describe("medical requests and cases", () => {
  let patientId: string;
  let caseId: string;
  let storage: MemoryStorage;

  beforeEach(async () => {
    await resetDatabase();
    patientId = await createUser();
    storage = new MemoryStorage();
    caseId = await createRequest(db, patientId);
  });

  const scan = (sop: string, study = "1.2.840.1") => addScanFile(db, storage, { patientId, requestId: caseId, bytes: makeDicom({ studyUid: study, sopUid: sop }) });
  const report = () => addRequestReport(db, storage, { patientId, requestId: caseId, file: { name: "Blood_Test.pdf", declaredType: "application/pdf", bytes: PDF_BYTES } });

  class RecordingSms implements SmsSender {
    messages: { to: string; text: string }[] = [];
    async sendVerificationCode() {}
    async sendMessage(to: string, text: string) {
      this.messages.push({ to, text });
    }
  }

  async function completeWizard() {
    await scan("1.1");
    await confirmRequestFiles(db, patientId, caseId);
    await saveRequestQuestions(db, patientId, caseId, { reason: "Please review my MRI", questions: ["Do I need surgery?"] });
    await submitRequest(db, patientId, caseId);
  }

  /** The patient's part, then the team's: returns the invoice the patient is asked to pay. */
  async function requestAndChoose(sms = new RecordingSms()) {
    await completeWizard();
    const radiologist = await addExpert(db, { name: "Anna Petrova", specialty: "Radiology" });
    const neurologist = await addExpert(db, { name: "Omar Haddad", specialty: "Neurology" });
    return chooseSpecialists(db, sms, {
      requestId: caseId,
      amountCents: 32000,
      specialists: [
        { expertId: radiologist, kind: "radiology", label: "Radiologist" },
        { expertId: neurologist, kind: "clinical", label: "Neurology" },
      ],
    });
  }

  it("numbers cases from #12341", async () => {
    await createRequest(db, patientId);
    expect((await listCases(db, patientId)).map((c) => c.number).sort()).toEqual([12341, 12342]);
  });

  it("groups DICOM files by series, makes one preview per series and cleans up on removal", async () => {
    const image = { rows: 64, cols: 64 };
    const file = (sop: string, series: string) =>
      addScanFile(db, storage, { patientId, requestId: caseId, bytes: makeDicom({ studyUid: "7", sopUid: sop, seriesUid: series, seriesDescription: `Body ${series}`, image }) });
    await file("7.1", "7.10");
    await file("7.2", "7.10");
    await file("7.3", "7.20");
    const { scans } = (await getCaseForPatient(db, patientId, caseId))!;
    expect(scans.map((s) => [s.seriesDescription, s.fileCount, Boolean(s.thumbnailKey)])).toEqual([
      ["Body 7.10", 2, true],
      ["Body 7.20", 1, true],
    ]);
    expect(storage.files.size).toBe(5); // three files, two previews
    expect(await getScanThumbnailForPatient(db, patientId, caseId, scans[0]!.id)).toBe(scans[0]!.thumbnailKey);
    expect(await getScanThumbnailForPatient(db, await createUser(), caseId, scans[0]!.id)).toBeNull();
    await removeScan(db, storage, patientId, caseId, scans[0]!.id);
    expect(storage.files.size).toBe(2);
  });

  it("stores a report's summary when summaries are on", async () => {
    const summarizer = { summarize: async () => "A blood test report." };
    const recordId = await addRequestReport(db, storage, {
      patientId, requestId: caseId, file: { name: "Blood.pdf", declaredType: "application/pdf", bytes: PDF_BYTES },
    }, summarizer);
    expect((await getCaseForPatient(db, patientId, caseId))!.reports.find((r) => r.id === recordId)!.summary).toBe("A blood test report.");
  });

  it("groups DICOM files by study and ignores repeats", async () => {
    expect((await scan("1.1")).status).toBe("added");
    expect((await scan("1.2")).status).toBe("added");
    expect((await scan("1.2")).status).toBe("duplicate");
    await scan("9.1", "1.2.840.2");
    const detail = await getCaseForPatient(db, patientId, caseId);
    expect(detail!.scans.map((s) => s.fileCount)).toEqual([2, 1]);
    expect(detail!.scans[0]).toMatchObject({ modality: "MR", studyDate: "2026-12-12", dicomPatientName: "Shukhrat Nazarkhudoev" });
    expect(storage.files.size).toBe(3);

    await removeScan(db, storage, patientId, caseId, detail!.scans[0]!.id);
    expect(storage.files.size).toBe(1);
  });

  it("rejects files that are not DICOM and other patients' cases, storing nothing", async () => {
    await expect(addScanFile(db, storage, { patientId, requestId: caseId, bytes: PDF_BYTES })).rejects.toThrow("not a DICOM");
    const stranger = await createUser();
    await expect(addScanFile(db, storage, { patientId: stranger, requestId: caseId, bytes: makeDicom({ studyUid: "1", sopUid: "2" }) })).rejects.toThrow(NotFoundError);
    expect(storage.files.size).toBe(0);
    expect(await db.select().from(requestScanFile)).toEqual([]);
  });

  it("keeps reports as medical records linked to the case", async () => {
    const recordId = await report();
    expect((await getCaseForPatient(db, patientId, caseId))!.reports.map((r) => r.title)).toEqual(["Blood Test"]);
    expect((await listCasesForRecord(db, patientId, recordId)).map((c) => c.number)).toEqual([12341]);
    await removeRequestReport(db, storage, patientId, caseId, recordId);
    expect(await db.select().from(medicalRecord)).toEqual([]);
  });

  const pay = (invoiceId: string) =>
    payInvoice(db, new TestPaymentProvider(), {
      patientId, invoiceId, method: "card", card: { brand: "visa", last4: "4242", expMonth: 4, expYear: 2029 }, receiptEmail: "a@b.co",
    });
  const statusOf = async () => (await getCaseForPatient(db, patientId, caseId))!.status;
  const assignmentsOf = async () => (await getCaseForPatient(db, patientId, caseId))!.specialists;
  const eventTypes = async () =>
    (await db.select().from(caseEvent).where(eq(caseEvent.requestId, caseId)).orderBy(caseEvent.createdAt)).map((e) => e.type);

  it("goes through the request steps in order and then sends the request to the team", async () => {
    await expect(confirmRequestFiles(db, patientId, caseId)).rejects.toThrow("at least one");
    await expect(saveRequestQuestions(db, patientId, caseId, { reason: "x", questions: [] })).rejects.toThrow(DomainError);
    await report();
    await confirmRequestFiles(db, patientId, caseId);
    await expect(submitRequest(db, patientId, caseId)).rejects.toThrow(DomainError);
    await saveRequestQuestions(db, patientId, caseId, { reason: "Second look", questions: ["One?", " ", "Two?"] });
    expect((await getCaseForPatient(db, patientId, caseId))!.questions.map((q) => q.text)).toEqual(["One?", "Two?"]);
    await expect(submitRequest(db, await createUser(), caseId)).rejects.toThrow(NotFoundError);
    await submitRequest(db, patientId, caseId);

    const sent = await getCaseForPatient(db, patientId, caseId);
    expect(sent).toMatchObject({ status: "submitted", requestStatus: "submitted", case: null, openInvoiceId: null });
    expect(sent!.submittedAt).not.toBeNull();
    expect(await db.select().from(invoice)).toEqual([]);
    await expect(scan("2.1")).rejects.toThrow("can no longer be changed");
    await expect(submitRequest(db, patientId, caseId)).rejects.toThrow(DomainError);
    expect((await listTeamWork(db)).newRequests.map((r) => r.number)).toEqual([12341]);
    expect(await eventTypes()).toEqual(["request.submitted"]);
  });

  it("creates the case when the team chooses specialists, with the invoice and a notice for the patient", async () => {
    const sms = new RecordingSms();
    const invoiceId = await requestAndChoose(sms);

    const [issued] = await db.select().from(invoice).where(eq(invoice.id, invoiceId));
    expect(issued).toMatchObject({ caseId, patientId, serviceAmountCents: 32000, status: "open" });
    expect(issued!.description).toBe("Second opinion · Case #12341 · Radiologist, Neurology");
    const detail = await getCaseForPatient(db, patientId, caseId);
    expect(detail).toMatchObject({ requestStatus: "case_created", status: "pending_payment", openInvoiceId: invoiceId });
    expect(detail!.case).toMatchObject({ id: caseId, status: "pending_payment" });
    expect(detail!.specialists.map((s) => [s.label, s.expert.name, s.status])).toEqual([
      ["Radiologist", "Anna Petrova", "assigned"],
      ["Neurology", "Omar Haddad", "assigned"],
    ]);
    expect((await listCases(db, patientId))[0]).toMatchObject({ status: "pending_payment", openInvoiceId: invoiceId });

    const [notice] = await listUnreadNotifications(db, patientId);
    expect(notice).toMatchObject({ requestId: caseId, href: `/pay/${invoiceId}`, actionLabel: "Review and pay" });
    expect(sms.messages).toHaveLength(1);
    expect(sms.messages[0]!.text).toContain("$320.00");

    expect(await getTeamItem(db, caseId)).toMatchObject({ status: "pending_payment", invoice: { id: invoiceId } });
    expect((await listTeamWork(db)).awaitingPayment.map((r) => r.id)).toEqual([caseId]);
    const again = await addExpert(db, { name: "Lena Ito", specialty: "Oncology" });
    await expect(
      chooseSpecialists(db, sms, { requestId: caseId, amountCents: 100, specialists: [{ expertId: again, kind: "clinical", label: "Oncology" }] }),
    ).rejects.toThrow("already been chosen");
    expect(await eventTypes()).toEqual(["request.submitted", "request.case_created", "case.created"]);
  });

  it("checks the team's choice", async () => {
    await completeWizard();
    const expertId = await addExpert(db, { name: "Anna Petrova", specialty: "Radiology" });
    const sms = new RecordingSms();
    const choose = (specialists: { expertId: string; kind: "radiology" | "clinical"; label: string }[], amountCents = 25000) =>
      chooseSpecialists(db, sms, { requestId: caseId, amountCents, specialists });
    await expect(choose([])).rejects.toThrow("at least one");
    await expect(choose([{ expertId, kind: "radiology", label: " " }])).rejects.toThrow("role");
    await expect(choose([{ expertId, kind: "radiology", label: "Radiologist" }], 0)).rejects.toThrow("fee");
    await expect(choose([{ expertId: "00000000-0000-4000-8000-000000000000", kind: "clinical", label: "X" }])).rejects.toThrow("from the list");
    await expect(choose([{ expertId, kind: "radiology", label: "A" }, { expertId, kind: "radiology", label: "B" }])).rejects.toThrow("once");
    expect(await statusOf()).toBe("submitted");
    expect(sms.messages).toEqual([]);
  });

  it("takes a paid case through review, opinions and the final report", async () => {
    const sms = new RecordingSms();
    const invoiceId = await requestAndChoose(sms);
    await expect(startReview(db, { caseId })).rejects.toThrow("payment due cannot become under review");
    expect((await pay(invoiceId)).ok).toBe(true);
    // Payment moves the case on to preparing the review straight away.
    const paid = await getCaseForPatient(db, patientId, caseId);
    expect(paid).toMatchObject({ status: "preparing_review", openInvoiceId: null });
    expect(paid!.case!.paidAt).not.toBeNull();
    expect(await listUnreadNotifications(db, patientId)).toEqual([]);

    await startReview(db, { caseId, actorId: "staff-1" });
    expect(await statusOf()).toBe("under_review");
    const [radiologist, neurologist] = await assignmentsOf();
    await startAssignment(db, radiologist!.id);
    await submitOpinion(db, storage, { assignmentId: radiologist!.id, summary: "No change since 2025.", notes: "", images: [{ title: "Axial", findings: "Stable", png: new Uint8Array([1, 2, 3]) }] });
    // One of two opinions in: still under review.
    expect(await statusOf()).toBe("under_review");
    expect((await assignmentsOf()).map((a) => a.status)).toEqual(["submitted", "assigned"]);
    await expect(submitOpinion(db, storage, { assignmentId: radiologist!.id, summary: "Again", notes: "" })).rejects.toThrow("already submitted");

    await askPatient(db, { caseId, expertId: neurologist!.expert.id, question: "Any headaches?" });
    const [question] = await listExpertQuestions(db, caseId);
    await expect(answerExpertQuestion(db, await createUser(), question!.question.id, "Hi")).rejects.toThrow(NotFoundError);
    await answerExpertQuestion(db, patientId, question!.question.id, "Sometimes in the morning.");

    await submitOpinion(db, storage, { assignmentId: neurologist!.id, summary: "Surgery is not needed now.", notes: "Follow up in 6 months." });
    expect(await statusOf()).toBe("report_preparation");

    // Opinions reach the patient only with the final report.
    const imageId = (await listCaseOpinions(db, caseId))[0]!.images[0]!.id;
    expect(await getOpinionImageForPatient(db, patientId, caseId, imageId)).toBeNull();
    await expect(publishFinalReport(db, sms, { caseId })).rejects.toThrow("Write the final report");
    await saveFinalReport(db, { caseId, text: "Both specialists agree: no surgery for now." });
    await publishFinalReport(db, sms, { caseId, actorId: "staff-1" });

    const done = await getCaseForPatient(db, patientId, caseId);
    expect(done).toMatchObject({ status: "completed", case: { finalReport: "Both specialists agree: no surgery for now." } });
    expect(await getOpinionImageForPatient(db, patientId, caseId, imageId)).toMatchObject({ mimeType: "image/png" });
    expect(await getOpinionImageForPatient(db, await createUser(), caseId, imageId)).toBeNull();
    expect((await listUnreadNotifications(db, patientId)).map((n) => n.actionLabel)).toEqual(["Read report", "Answer", "View case"]);
    expect(sms.messages.at(-1)!.text).toContain("final report");
    await expect(saveFinalReport(db, { caseId, text: "Changed" })).rejects.toThrow("can't be changed");
    expect(await eventTypes()).toEqual([
      "request.submitted",
      "request.case_created",
      "case.created",
      "case.paid",
      "case.preparing_review",
      "case.under_review",
      "assignment.reviewing",
      "assignment.submitted",
      "assignment.submitted",
      "case.report_preparation",
      "case.completed",
    ]);
  });

  it("works out when all opinions are in from the specialists who are taking part", async () => {
    await pay(await requestAndChoose());
    const [radiologist, neurologist] = await assignmentsOf();
    const extra = await addExpert(db, { name: "Lena Ito", specialty: "Oncology" });
    await addAssignment(db, { caseId, specialist: { expertId: extra, kind: "clinical", label: "Oncology" } });
    await expect(addAssignment(db, { caseId, specialist: { expertId: extra, kind: "clinical", label: "Oncology" } })).rejects.toThrow("already on the case");
    await startReview(db, { caseId });
    await submitOpinion(db, storage, { assignmentId: radiologist!.id, summary: "Fine.", notes: "" });
    await submitOpinion(db, storage, { assignmentId: neurologist!.id, summary: "Fine.", notes: "" });
    expect(await statusOf()).toBe("under_review");
    const oncology = (await assignmentsOf()).find((a) => a.label === "Oncology")!;
    await expect(declineAssignment(db, { assignmentId: oncology.id, reason: " " })).rejects.toThrow("reason");
    // The last specialist can't take part: the others are done, so the report can be prepared.
    await declineAssignment(db, { assignmentId: oncology.id, reason: "On leave" });
    expect(await statusOf()).toBe("report_preparation");
    await expect(declineAssignment(db, { assignmentId: radiologist!.id, reason: "x" })).rejects.toThrow("can no longer be changed");
  });

  it("needs a specialist taking part before the review can start", async () => {
    await pay(await requestAndChoose());
    for (const a of await assignmentsOf()) await declineAssignment(db, { assignmentId: a.id, reason: "Unavailable" });
    await expect(startReview(db, { caseId })).rejects.toThrow("Add a specialist");
  });

  it("lets the team cancel a submitted request", async () => {
    await completeWizard();
    const sms = new RecordingSms();
    await expect(cancelRequest(db, sms, { requestId: caseId, reason: "" })).rejects.toThrow("reason");
    await cancelRequest(db, sms, { requestId: caseId, reason: "We can't review this type of scan." });
    expect(await getCaseForPatient(db, patientId, caseId)).toMatchObject({ status: "cancelled", cancelReason: "We can't review this type of scan." });
    expect(sms.messages).toHaveLength(1);
    const expertId = await addExpert(db, { name: "Anna Petrova", specialty: "Radiology" });
    await expect(chooseSpecialists(db, sms, { requestId: caseId, amountCents: 100, specialists: [{ expertId, kind: "radiology", label: "R" }] })).rejects.toThrow(
      "can't be given specialists",
    );
  });

  it("cancels an unpaid case without charging, cancelling its invoice", async () => {
    const invoiceId = await requestAndChoose();
    const sms = new RecordingSms();
    expect(await cancelCase(db, sms, new TestPaymentProvider(), { caseId, reason: "Specialists unavailable." })).toBe("cancelled");
    expect(await statusOf()).toBe("cancelled");
    expect((await db.select().from(invoice).where(eq(invoice.id, invoiceId)))[0]!.status).toBe("void");
    await expect(pay(invoiceId)).rejects.toThrow("cancelled");
    expect(await listUnreadNotifications(db, patientId)).toHaveLength(1);
    await expect(cancelRequest(db, sms, { requestId: caseId, reason: "x" })).rejects.toThrow("cancel its case instead");
  });

  it("refunds a paid case that is cancelled, once", async () => {
    const invoiceId = await requestAndChoose();
    await pay(invoiceId);
    await startReview(db, { caseId });
    const sms = new RecordingSms();
    const provider = new TestPaymentProvider();
    expect(await cancelCase(db, sms, provider, { caseId, reason: "The patient asked to cancel." })).toBe("refunded");

    expect(await getCaseForPatient(db, patientId, caseId)).toMatchObject({ status: "refunded", case: { cancelReason: "The patient asked to cancel." } });
    expect((await db.select().from(invoice).where(eq(invoice.id, invoiceId)))[0]).toMatchObject({ status: "refunded" });
    const [refunded] = await db.select().from(payment).where(eq(payment.invoiceId, invoiceId));
    expect(refunded!.refundedAt).not.toBeNull();
    expect(refunded!.refundReference).toMatch(/^test_refund_/);
    expect(sms.messages[0]!.text).toContain("$320.00 refunded");
    await expect(cancelCase(db, sms, provider, { caseId, reason: "Again" })).rejects.toThrow("refunded can't be cancelled");
    expect(await eventTypes()).toContain("case.refunded");
  });

  it("won't cancel a completed case", async () => {
    await pay(await requestAndChoose());
    await startReview(db, { caseId });
    await createExampleOpinions(db, storage, caseId);
    await saveFinalReport(db, { caseId, text: "Done." });
    await publishFinalReport(db, new RecordingSms(), { caseId });
    await expect(cancelCase(db, new RecordingSms(), new TestPaymentProvider(), { caseId, reason: "x" })).rejects.toThrow("complete can't be cancelled");
  });

  it("writes example opinions in development, asking the patient a question", async () => {
    const invoiceId = await requestAndChoose();
    await pay(invoiceId);
    await expect(createExampleOpinions(db, storage, caseId)).rejects.toThrow("Start the review first");
    await startReview(db, { caseId });
    await createExampleOpinions(db, storage, caseId);
    expect(await statusOf()).toBe("report_preparation");
    expect((await listCaseOpinions(db, caseId)).map((o) => [o.label, o.images.length])).toEqual([
      ["Radiologist", 2],
      ["Neurology", 0],
    ]);
    expect(await listExpertQuestions(db, caseId)).toHaveLength(1);
  });
});
