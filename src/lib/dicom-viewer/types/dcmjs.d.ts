// dcmjs ships without type declarations; the viewer uses a few of its functions.
declare module "dcmjs" {
  const dcmjs: {
    data: {
      DicomMessage: { readFile(buffer: ArrayBuffer, options?: Record<string, unknown>): { dict: Record<string, unknown>; meta: Record<string, unknown> } };
      DicomMetaDictionary: { naturalizeDataset(dict: Record<string, unknown>): Record<string, unknown>; namifyDataset(dict: Record<string, unknown>): Record<string, unknown> };
      datasetToDict(dataset: Record<string, unknown>): { write(): ArrayBuffer };
    };
  };
  export default dcmjs;
}
