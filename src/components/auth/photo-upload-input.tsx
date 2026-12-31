"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Camera, CheckCircle2, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  profilePhotoFrameClass,
  profilePhotoImageClass,
} from "@/components/ui/profile-photo-frame";
import { prepareProfilePhoto } from "@/lib/avatars/crop-avatar";
import { cn } from "@/lib/utils";

interface PhotoUploadInputProps {
  id: string;
  onChange: (file: File | null) => void;
  initialPreview?: string | null;
  className?: string;
  copy?: {
    placeholder?: string;
    cropHint?: string;
  };
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function PhotoUploadInput({
  id,
  onChange,
  initialPreview = null,
  className,
  copy,
}: PhotoUploadInputProps) {
  const t = useTranslations("auth");
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(initialPreview);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number | null>(null);
  const [isBlob, setIsBlob] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [cropError, setCropError] = useState<string | null>(null);

  useEffect(() => {
    setPreview(initialPreview);
    setIsBlob(false);
    setFileName(null);
    setFileSize(null);
  }, [initialPreview]);

  useEffect(() => {
    return () => {
      if (isBlob && preview) URL.revokeObjectURL(preview);
    };
  }, [isBlob, preview]);

  const handleChange = async (file: File | null) => {
    if (isBlob && preview) URL.revokeObjectURL(preview);

    if (!file) {
      setPreview(initialPreview);
      setFileName(null);
      setFileSize(null);
      setIsBlob(false);
      setCropError(null);
      onChange(null);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setProcessing(true);
    setCropError(null);

    try {
      const prepared = await prepareProfilePhoto(file);
      const url = URL.createObjectURL(prepared);
      setPreview(url);
      setFileName(prepared.name);
      setFileSize(prepared.size);
      setIsBlob(true);
      onChange(prepared);
    } catch {
      setCropError(t("photoCropFailed"));
      setPreview(initialPreview);
      setFileName(null);
      setFileSize(null);
      setIsBlob(false);
      onChange(null);
      if (inputRef.current) inputRef.current.value = "";
    } finally {
      setProcessing(false);
    }
  };

  const hasSavedPhoto = Boolean(preview);
  const hasNewSelection = Boolean(fileName || (preview && preview !== initialPreview));

  return (
    <div className={cn("space-y-3.5 pt-2", className)}>
      <div
        className={cn(
          profilePhotoFrameClass,
          "mx-auto aspect-[4/5] w-full max-w-[152px]"
        )}
      >
        {preview ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="" className={profilePhotoImageClass} />
            <span className="pointer-events-none absolute bottom-2 right-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur-sm">
              {t("photoRatioBadge")}
            </span>
          </>
        ) : processing ? (
          <div className="flex h-full min-h-[190px] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-400" />
          </div>
        ) : (
          <div className="flex h-full min-h-[190px] flex-col items-center justify-center gap-2 px-4 text-center text-muted-foreground">
            <Camera className="h-8 w-8 opacity-70" />
            <span className="text-xs leading-snug">
              {copy?.placeholder ?? t("photoPlaceholder")}
            </span>
          </div>
        )}
      </div>

      <div className="space-y-2.5">
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => void handleChange(e.target.files?.[0] ?? null)}
          disabled={processing}
        />
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 rounded-xl border-white/15 bg-white/[0.04] px-4 text-sm font-semibold gap-2"
            onClick={() => inputRef.current?.click()}
            disabled={processing}
          >
            {processing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
            {processing
              ? t("photoProcessing")
              : hasSavedPhoto
                ? t("changePhoto")
                : t("selectPhoto")}
          </Button>
          {hasNewSelection && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 rounded-xl px-3 text-sm text-muted-foreground hover:text-foreground gap-1.5"
              onClick={() => void handleChange(null)}
              disabled={processing}
            >
              <X className="h-4 w-4" />
              {t("removePhoto")}
            </Button>
          )}
        </div>

        {fileName ? (
          <div className="mx-auto flex max-w-xs items-center justify-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
            <span className="truncate font-medium">
              {fileName}
              {fileSize !== null ? ` · ${formatFileSize(fileSize)}` : ""}
            </span>
            <span className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
              {t("photoReadyToSave")}
            </span>
          </div>
        ) : !hasSavedPhoto ? (
          <p className="text-center text-xs text-muted-foreground">
            {t("noPhotoSelected")}
          </p>
        ) : null}

        {cropError && (
          <p className="text-center text-sm text-red-400">{cropError}</p>
        )}
        {!cropError && !fileName && !processing && (
          <p className="text-center text-xs text-muted-foreground leading-relaxed">
            {copy?.cropHint ?? t("photoCropHint")}
          </p>
        )}
      </div>
    </div>
  );
}
