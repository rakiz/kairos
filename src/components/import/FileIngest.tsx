import { useState, type DragEvent } from "react";
import { readXlsx, XlsxError } from "../../io/xlsx";
import type { IngestedFile } from "../../io/importInput";

// Reads the dropped files in the browser. A reader failure becomes a per-file error row, never a thrown error.
async function readOne(file: File): Promise<Omit<IngestedFile, "id">> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return { name: file.name, workbook: await readXlsx(bytes) };
  } catch (error) {
    if (error instanceof XlsxError) return { name: file.name, error: { kind: error.kind, path: error.path } };
    return { name: file.name, error: { kind: "read", path: file.name } };
  }
}

interface FileIngestProps {
  // Name of the field this drop target feeds (the region's accessible name).
  label: string;
  multiple: boolean;
  onRead: (files: Omit<IngestedFile, "id">[]) => void;
}

const ACTION = "cursor-pointer border-b border-ink pb-px font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase";

// One drop target of one import field (§7.4 step 1). Recognition and admission to the field are done by the caller.
export default function FileIngest({ label, multiple, onRead }: FileIngestProps) {
  const [dragging, setDragging] = useState(false);

  async function receive(list: FileList | null) {
    if (list === null || list.length === 0) return;
    onRead(await Promise.all(Array.from(list, readOne)));
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void receive(event.dataTransfer.files);
  }

  return (
    <section aria-label={label} className={`mt-2 border border-dashed px-6 py-5 ${dragging ? "border-ink" : "border-hair"}`}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}>
      <label className={`inline-block ${ACTION}`}>
        {multiple ? "Choisir des fichiers" : "Choisir un fichier"}
        <input type="file" accept=".xlsx" multiple={multiple} className="sr-only"
          onChange={(event) => void receive(event.target.files)} />
      </label>
    </section>
  );
}
