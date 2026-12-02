import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { fetchCandidateResume } from "../api/candidates";

type Props = {
  candidateId: string;
  filename: string;
};

type Preview = { kind: "pdf"; url: string } | { kind: "text"; text: string };

export default function CandidateResumeActions({
  candidateId,
  filename,
}: Props) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (preview?.kind === "pdf") URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (preview && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [preview]);

  async function handleResume(action: "preview" | "download") {
    setBusy(true);

    try {
      const file = await fetchCandidateResume(candidateId);

      if (action === "download") {
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        return;
      }

      if (/\.pdf$/i.test(filename)) {
        const header = await file.slice(0, 5).text();
        if (header !== "%PDF-") throw new Error("Invalid PDF");

        const pdf = new Blob([file], { type: "application/pdf" });
        setPreview({ kind: "pdf", url: URL.createObjectURL(pdf) });
      } else if (/\.docx$/i.test(filename)) {
        const mammoth = await import("mammoth");
        const { value } = await mammoth.extractRawText({
          arrayBuffer: await file.arrayBuffer(),
        });
        setPreview({
          kind: "text",
          text: value.trim() || "No readable text found in this document.",
        });
      } else {
        toast.error("Preview is available for PDF and DOCX files.");
      }
    } catch {
      toast.error(
        action === "preview"
          ? "Couldn’t preview this résumé. Try downloading it."
          : "Couldn’t download the résumé. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const buttonClass =
    "rounded-md p-2 text-teal-700 hover:bg-teal-50 focus-visible:ring-2 " +
    "focus-visible:ring-teal-600 disabled:opacity-50";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 break-all">{filename}</span>

        <button
          type="button"
          title="Preview résumé"
          aria-label="Preview résumé"
          aria-expanded={preview !== null}
          disabled={busy}
          className={buttonClass}
          aria-haspopup="dialog"
          onClick={() => void handleResume("preview")}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>

        <button
          type="button"
          title="Download résumé"
          aria-label="Download résumé"
          disabled={busy}
          className={buttonClass}
          onClick={() => void handleResume("download")}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
          </svg>
        </button>
      </div>

      {busy && (
        <p role="status" className="text-xs text-gray-500">
          Loading résumé…
        </p>
      )}

      <dialog
        ref={dialogRef}
        aria-label={`Résumé preview for ${filename}`}
        onClose={() => setPreview(null)}
        className="fixed inset-0 m-auto h-[85dvh] w-[94vw] max-w-4xl
             overflow-hidden rounded-xl border-0 bg-white p-0 shadow-xl
             backdrop:bg-black/50"
      >
        {preview && (
          <div className="flex h-full flex-col">
            <header className="flex items-center justify-between gap-4 border-b px-4 py-3">
              <h2 className="truncate text-sm font-semibold text-gray-900">
                {filename}
              </h2>

              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="shrink-0 rounded-md px-3 py-1.5 text-sm font-medium
                     text-teal-700 hover:bg-teal-50"
              >
                Close
              </button>
            </header>

            {preview.kind === "pdf" ? (
              <iframe
                src={preview.url}
                title={`PDF preview of ${filename}`}
                className="min-h-0 w-full flex-1 border-0"
              />
            ) : (
              <div className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap p-4 text-sm">
                {preview.text}
              </div>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
