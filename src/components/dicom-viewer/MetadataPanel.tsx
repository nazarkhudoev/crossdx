"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { headerDataSet } from "@/lib/dicom-viewer/dicom/metadata-provider";
import { seriesForViewport, viewportInfo, viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { formatDate, formatName, formatTime } from "./ui";

type Row = [label: string, value: ReactNode | null | undefined];

function Section({ title, rows }: { title: string; rows: Row[] }) {
  const present = rows.filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (!present.length) return null;
  return (
    <details open className="group border-b border-white/10">
      <summary className="flex cursor-pointer list-none items-center gap-1 px-3 py-2 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase hover:bg-white/5">
        <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
        {title}
      </summary>
      <dl className="grid grid-cols-[minmax(0,42%)_minmax(0,1fr)] gap-x-2 gap-y-1 px-3 pb-2.5 text-[12px]">
        {present.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="truncate text-zinc-500" title={label}>
              {label}
            </dt>
            <dd className="break-words text-zinc-200 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

const list = (v: string | undefined, digits = 2) =>
  v
    ? v
        .split("\\")
        .map((x) => {
          const n = Number.parseFloat(x);
          return Number.isFinite(n) ? String(Math.round(n * 10 ** digits) / 10 ** digits) : x;
        })
        .join(" \\ ")
    : null;

const UID = ({ value }: { value: string | undefined }) => (value ? <span className="font-mono text-[10.5px] break-all text-zinc-300">{value}</span> : null);

/** DICOM attributes of the image shown in the active viewport. Missing attributes are left out. */
export function MetadataPanel() {
  const activeId = viewer.use((s) => s.activeViewportId);
  viewer.use((s) => s.cells); // re-read when series change
  const info = viewportInfo.use(activeId);
  const series = seriesForViewport(activeId);
  const study = viewer.use((s) => (series ? s.studies.find((st) => st.key === series.studyKey) : undefined));
  const imageId = info?.imageId ?? series?.imageIds[0] ?? null;
  const ds = imageId ? headerDataSet(imageId) : undefined;

  if (!series || !ds) return <p className="p-4 text-center text-xs text-zinc-500">Select a viewport with an image to see its details.</p>;
  const s = (tag: string) => ds.string(tag)?.trim() || undefined;
  const thickness = s("x00180050");
  const frames = ds.intString("x00280008");
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <Section
        title="Patient"
        rows={[
          ["Name", formatName(s("x00100010") ?? null)],
          ["Patient ID", s("x00100020")],
          ["Birth date", formatDate(s("x00100030") ?? null)],
          ["Sex", s("x00100040")],
          ["Age", s("x00101010")],
        ]}
      />
      <Section
        title="Study"
        rows={[
          ["Date", formatDate(s("x00080020") ?? null)],
          ["Time", formatTime(s("x00080030") ?? null)],
          ["Description", s("x00081030")],
          ["Accession no.", s("x00080050")],
          ["Study ID", s("x00200010")],
          ["Referring physician", formatName(s("x00080090") ?? null)],
          ["Institution", s("x00080080")],
          ["Study UID", <UID key="u" value={s("x0020000d")} />],
        ]}
      />
      <Section
        title="Series"
        rows={[
          ["Description", s("x0008103e")],
          ["Series no.", s("x00200011")],
          ["Modality", s("x00080060")],
          ["Body part", s("x00180015")],
          ["Slice thickness", thickness ? `${list(thickness)} mm` : null],
          ["Spacing between slices", series.sliceSpacing ? `${series.sliceSpacing.toFixed(2)} mm` : null],
          ["Number of images", String(series.imageIds.length)],
          ["Orientation", series.orientation],
          ["Volume", series.reconstructable ? "Can be reconstructed (MPR / 3D)" : series.reconstructableReason],
          ["Manufacturer", [s("x00080070"), s("x00081090")].filter(Boolean).join(" ") || null],
          ["Series UID", <UID key="u" value={s("x0020000e")} />],
        ]}
      />
      <Section
        title="Image"
        rows={[
          ["Instance no.", s("x00200013")],
          [series.isMultiFrame ? "Frame" : "Position in series", info && info.imageCount > 0 ? `${info.imageIndex + 1} of ${info.imageCount}` : null],
          ["Number of frames", frames && frames > 1 ? String(frames) : null],
          ["Image position", list(s("x00200032"))],
          ["Image orientation", list(s("x00200037"), 4)],
          ["Pixel spacing", s("x00280030") ? `${list(s("x00280030"), 4)} mm` : null],
          ["Imager pixel spacing", s("x00181164") ? `${list(s("x00181164"), 4)} mm` : null],
          ["Rows × columns", `${ds.uint16("x00280010")} × ${ds.uint16("x00280011")}`],
          ["Slice location", s("x00201041") ? `${list(s("x00201041"))} mm` : null],
          ["Bits stored", ds.uint16("x00280101")?.toString()],
          ["Photometric", s("x00280004")],
          ["Rescale", s("x00281053") || s("x00281052") ? `slope ${s("x00281053") ?? 1}, intercept ${s("x00281052") ?? 0}` : null],
          ["Window (file)", s("x00281051") ? `W ${list(s("x00281051"), 0)}  C ${list(s("x00281050"), 0)}` : null],
          ["Window (shown)", info?.windowWidth !== null && info?.windowWidth !== undefined ? `W ${info.windowWidth}  C ${info.windowCenter}` : null],
          ["Transfer syntax", <UID key="t" value={s("x00020010")} />],
          ["SOP instance UID", <UID key="u" value={s("x00080018")} />],
        ]}
      />
      <p className="px-3 py-2 text-[11px] text-zinc-500">{study?.patientName ? "" : ""}Files are read in your browser and are not uploaded.</p>
    </div>
  );
}
