/**
 * Images handed to the viewer by the page that embeds it (for example a
 * specialist's case), instead of files the user opens. The viewer knows
 * nothing about cases: it downloads the files, shows the title and back link,
 * and offers the capture action if one is given.
 */
export interface RemoteFile {
  url: string;
  name: string;
  /** Exact size in bytes; a download of any other size is refused. */
  size?: number;
  /** SeriesInstanceUID, so a series can be downloaded ahead of the others. */
  seriesUid?: string;
}

export interface ViewerSource {
  title: string;
  backHref: string;
  backLabel: string;
  files: RemoteFile[];
  /** SeriesInstanceUID to show first. */
  initialSeriesUid?: string | null;
  /** Whether the "original files" exports are offered. */
  allowOriginalDownload: boolean;
  /** Saves a screenshot of the active viewport somewhere (e.g. into an opinion). */
  capture?: { label: string; save(png: Blob, title: string): Promise<void> };
}
