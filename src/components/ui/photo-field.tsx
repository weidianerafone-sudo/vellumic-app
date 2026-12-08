"use client";

import { useRef, useState } from "react";
import { ImagePlus, LoaderCircle, RefreshCw, Trash2 } from "lucide-react";
import { ACCEPTED_IMAGES, uploadImage, useImageUrl } from "@/lib/attachments";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** A stored photo, shown through a private signed link (with a soft placeholder while loading). */
export function StoredImage({ path, alt, className }: { path?: string | null; alt: string; className?: string }) {
  const url = useImageUrl(path);
  const [loaded, setLoaded] = useState<string | null>(null);
  if (!path) return null;
  return (
    <span className={cn("relative block overflow-hidden bg-panel", className)}>
      {url && (
        // Signed links change and are private, so next/image optimisation can't be used here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={alt}
          loading="lazy"
          onLoad={() => setLoaded(url)}
          className={cn("size-full object-cover transition-opacity duration-300", loaded === url ? "opacity-100" : "opacity-0")}
        />
      )}
      {loaded !== url && <span className="absolute inset-0 animate-pulse bg-line/60" />}
    </span>
  );
}

/**
 * Pick, replace or remove one photo. Uploads right away and reports the new path;
 * the caller saves the path with the item (and cleans up if the item is not saved).
 */
export function PhotoField({
  value,
  onChange,
  onUploaded,
  compact = false,
}: {
  value?: string;
  onChange: (path: string | undefined) => void;
  /** Called with every newly uploaded path (so unsaved uploads can be removed on cancel). */
  onUploaded?: (path: string) => void;
  compact?: boolean;
}) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const path = await uploadImage(file);
      onUploaded?.(path);
      onChange(path);
    } catch (e) {
      setError(t(e instanceof Error ? e.message : "Upload failed"));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const fileInput = (
    <input
      ref={input}
      type="file"
      accept={ACCEPTED_IMAGES}
      className="hidden"
      onChange={(e) => void pick(e.target.files?.[0])}
    />
  );

  if (!value) {
    return (
      <div>
        {fileInput}
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void pick(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line text-sm font-semibold text-muted transition-colors hover:border-brand/40 hover:bg-panel hover:text-ink disabled:opacity-60",
            compact ? "h-11" : "h-24 flex-col",
          )}
        >
          {busy ? <LoaderCircle className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
          <span>{busy ? t("Uploading…") : t("Add a photo")}</span>
          {!compact && !busy && <span className="text-[11px] font-medium text-faint">{t("JPG, PNG or WebP · drop it here or click")}</span>}
        </button>
        {error && <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--ev-health-ink)]">{error}</p>}
      </div>
    );
  }

  return (
    <div>
      {fileInput}
      <div className="group relative overflow-hidden rounded-2xl border border-line">
        <StoredImage path={value} alt={t("Photo")} className={compact ? "h-28 w-full" : "aspect-[16/9] w-full"} />
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-black/40 text-white">
            <LoaderCircle className="size-6 animate-spin" />
          </span>
        )}
        <div className="absolute right-2 top-2 flex gap-1.5">
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-black/60 px-3 text-xs font-semibold text-white backdrop-blur transition-colors hover:bg-black/80"
          >
            <RefreshCw className="size-3.5" /> {t("Replace")}
          </button>
          <button
            type="button"
            aria-label={t("Remove photo")}
            onClick={() => onChange(undefined)}
            className="grid size-8 place-items-center rounded-full bg-black/60 text-white backdrop-blur transition-colors hover:bg-[var(--ev-health-solid)]"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--ev-health-ink)]">{error}</p>}
    </div>
  );
}
