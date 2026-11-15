"use client";

import { ArrowUp, Check, ChevronDown, FileText, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { uploadRecordsAction } from "@/app/actions";
import { FormError } from "@/components/ui/field";
import { CATEGORY_LABELS, RECORD_CATEGORIES } from "@/lib/domain/records";
import { ALLOWED_MIME_TYPES, MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } from "@/lib/files/validate";
import { formatFileSize } from "@/lib/format";

type Props = {
  /** Where the secondary button leads, and what it says. */
  secondary: { href: string; label: string };
  /** "onboarding" continues to the portal; "portal" returns to the records list. */
  next: "onboarding" | "portal";
};

export function UploadForm({ secondary, next }: Props) {
  const [state, action, pending] = useActionState(uploadRecordsAction, undefined);
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // A rejected submit resets the form's fields; put the chosen files back.
  useEffect(() => {
    if (!state || !inputRef.current) return;
    const transfer = new DataTransfer();
    files.forEach((file) => transfer.items.add(file));
    inputRef.current.files = transfer.files;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only after a server response
  }, [state]);

  const errors = state?.fieldErrors ?? {};
  const ready = files.length > 0 && category !== "" && confirmed;

  /** Keeps the hidden file input in step with the chosen list, so the form submits it. */
  function sync(nextFiles: File[]) {
    setFiles(nextFiles);
    if (inputRef.current) {
      const transfer = new DataTransfer();
      nextFiles.forEach((file) => transfer.items.add(file));
      inputRef.current.files = transfer.files;
    }
  }

  function addFiles(incoming: File[]) {
    const accepted: File[] = [];
    let problem: string | null = null;
    for (const file of incoming) {
      if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
        problem = `"${file.name}" is not a PDF, JPG or PNG file.`;
      } else if (file.size > MAX_FILE_BYTES) {
        problem = `"${file.name}" is larger than 20 MB.`;
      } else if (!files.some((f) => f.name === file.name && f.size === file.size)) {
        accepted.push(file);
      }
    }
    let merged = [...files, ...accepted];
    if (merged.length > MAX_FILES_PER_UPLOAD) {
      merged = merged.slice(0, MAX_FILES_PER_UPLOAD);
      problem = `You can upload up to ${MAX_FILES_PER_UPLOAD} files at a time.`;
    }
    setLocalError(problem);
    sync(merged);
  }

  return (
    <form action={action} className="flex w-full max-w-[1120px] flex-col gap-[24px]">
      <input type="hidden" name="next" value={next} />

      <div className="flex flex-col gap-[10px]">
        <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-teal-heading">
          Upload your medical files
        </h1>
        <p className="text-[15px] leading-[22px] text-body">
          Bring your health information together. Add records you&apos;d like to share with your care team.
        </p>
      </div>

      <div className="flex flex-col items-stretch gap-[24px] lg:flex-row lg:gap-[48px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[24px]">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              addFiles([...e.dataTransfer.files]);
            }}
            className={`flex min-h-[200px] flex-col items-center justify-center gap-[10px] rounded-[12px] border border-dashed border-teal px-[16px] py-[28px] ${
              dragging ? "bg-[#e2f0f0]" : "bg-teal-surface"
            }`}
          >
            <span className="flex size-[36px] items-center justify-center rounded-[10px] bg-white text-teal">
              <ArrowUp size={17} strokeWidth={2.5} />
            </span>
            <p className="text-[16px] leading-[22px] font-semibold text-teal-heading">Drag and drop your files here</p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex h-[38px] w-[132px] items-center justify-center rounded-[8px] border border-line bg-white text-[14px] leading-[20px] font-medium text-teal-heading hover:bg-subtle"
            >
              Browse files
            </button>
            <p className="text-[12px] leading-[18px] text-body">PDF, JPG or PNG · Up to 20 MB per file</p>
            <input
              ref={inputRef}
              type="file"
              name="files"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              className="sr-only"
              tabIndex={-1}
              aria-label="Choose medical files"
              onChange={(e) => addFiles([...(e.target.files ?? [])])}
            />
          </div>

          {localError && (
            <p role="alert" className="-mt-[12px] text-[12px] leading-[18px] text-danger">
              {localError}
            </p>
          )}

          {files.length > 0 && (
            <ul className="-mt-[8px] flex flex-col gap-[8px]" aria-label="Files to upload">
              {files.map((file) => (
                <li key={`${file.name}-${file.size}`} className="flex items-center gap-[12px] rounded-[8px] border border-line bg-white px-[14px] py-[10px]">
                  <FileText size={18} strokeWidth={1.75} className="shrink-0 text-action" />
                  <span className="min-w-0 flex-1 truncate text-[13px] leading-[20px] font-medium text-ink">{file.name}</span>
                  <span className="shrink-0 text-[12px] leading-[18px] text-muted">{formatFileSize(file.size)}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${file.name}`}
                    onClick={() => sync(files.filter((f) => f !== file))}
                    className="shrink-0 rounded-[4px] p-[2px] text-muted hover:bg-subtle hover:text-ink"
                  >
                    <X size={16} strokeWidth={1.75} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col gap-[8px]">
            <label htmlFor="category" className="text-[14px] leading-[20px] font-medium text-ink">
              Document type
            </label>
            <div
              className={`flex h-[48px] items-center rounded-[8px] border bg-white px-[16px] focus-within:border-[1.5px] focus-within:border-action ${
                errors.category ? "border-danger" : "border-line"
              }`}
            >
              <select
                id="category"
                name="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={`field-reset h-full flex-1 text-[15px] leading-[22px] ${category ? "text-ink" : "text-body"}`}
              >
                <option value="" disabled>
                  Select a document type
                </option>
                {RECORD_CATEGORIES.map((value) => (
                  <option key={value} value={value}>
                    {CATEGORY_LABELS[value].upload}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} strokeWidth={2} className="pointer-events-none shrink-0 text-body" />
            </div>
            {errors.category && (
              <p role="alert" className="text-[12px] leading-[18px] text-danger">
                {errors.category}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-[8px]">
            <label htmlFor="notes" className="text-[14px] leading-[20px] font-medium text-ink">
              Notes for your care team (optional)
            </label>
            <textarea
              id="notes"
              name="notes"
              maxLength={1000}
              defaultValue={state?.values?.notes}
              placeholder="Add context about these records or anything we should know."
              className="h-[88px] resize-none rounded-[8px] border border-line bg-white px-[16px] py-[14px] text-[13px] leading-[20px] text-ink outline-none focus:border-[1.5px] focus:border-action"
            />
          </div>
        </div>

        <aside className="flex flex-col gap-[20px] rounded-[12px] bg-teal-surface p-[28px] lg:w-[368px] lg:shrink-0">
          <h2 className="text-[17px] leading-[24px] font-semibold text-teal-heading">A clearer picture of your health</h2>
          <p className="text-[13px] leading-[20px] text-body">
            Start with the records that matter most to your care. You can add more later.
          </p>
          <ul className="flex list-disc flex-col gap-[12px] pl-[18px] text-[13px] leading-[20px] text-body marker:text-body">
            <li className="pl-[6px]">Lab results and blood tests</li>
            <li className="pl-[6px]">Imaging and radiology reports</li>
            <li className="pl-[6px]">Prescriptions and medication lists</li>
            <li className="pl-[6px]">Visit summaries and referral letters</li>
          </ul>
          <span className="h-px w-full bg-line" />
          <div className="flex flex-col gap-[8px]">
            <h3 className="text-[14px] leading-[20px] font-medium text-teal-heading">Before you upload</h3>
            <p className="text-[13px] leading-[20px] text-body">
              Make sure your name, dates and all pages are clearly visible. Avoid blurry photos or password-protected
              files.
            </p>
          </div>
        </aside>
      </div>

      <div className="flex flex-col gap-[6px]">
        <label className="flex cursor-pointer items-start gap-[12px]">
          <input
            type="checkbox"
            name="confirmed"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="peer sr-only"
          />
          <span className="flex size-[20px] shrink-0 items-center justify-center rounded-[4px] border border-line-strong bg-white text-transparent peer-checked:border-action peer-checked:bg-action peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action">
            <Check size={14} strokeWidth={3} />
          </span>
          <span className="max-w-[850px] text-[13px] leading-[20px] text-body">
            I confirm these files belong to me or someone I&apos;m authorized to represent, and I agree to share them
            with my care team.
          </span>
        </label>
        {errors.confirmed && (
          <p role="alert" className="text-[12px] leading-[18px] text-danger">
            {errors.confirmed}
          </p>
        )}
      </div>

      <FormError message={state?.error} />

      <div className="flex flex-col gap-[16px] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-[3px]">
          <p className="text-[13px] leading-[20px] font-medium text-teal-heading">Your health information stays private</p>
          <p className="text-[12px] leading-[18px] text-body">
            Only upload records you&apos;re comfortable sharing with your care team.
          </p>
        </div>
        <div className="flex gap-[12px]">
          <Link
            href={secondary.href}
            className="flex h-[48px] min-w-[100px] items-center justify-center rounded-[8px] border border-line bg-white px-[20px] text-[14px] leading-[20px] font-medium text-teal-heading hover:bg-subtle"
          >
            {secondary.label}
          </Link>
          <button
            type="submit"
            disabled={!ready || pending}
            className="flex h-[48px] w-[212px] items-center justify-center rounded-[8px] border border-action bg-action text-[14px] leading-[20px] font-medium text-white hover:bg-action-hover disabled:cursor-not-allowed disabled:border-line disabled:bg-subtle disabled:text-teal-heading"
          >
            {pending ? "Uploading…" : "Upload and continue"}
          </button>
        </div>
      </div>
    </form>
  );
}
