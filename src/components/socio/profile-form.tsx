"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { uploadAvatarForUser } from "@/lib/avatars/upload";
import { uploadBoxLogoViaApi } from "@/lib/box/upload-logo";
import { PhotoUploadInput } from "@/components/auth/photo-upload-input";
import { useRouter } from "@/i18n/routing";
import { SocioPageHeader } from "@/components/socio/socio-page-header";
import type { Profile } from "@/types/database";

export function ProfileForm({
  profile,
  email,
  variant = "default",
  subtitle,
  boxLogoUrl = null,
  hideMobileHeader = false,
}: {
  profile: Profile;
  email?: string | null;
  variant?: "default" | "coach" | "box_owner";
  subtitle?: string;
  boxLogoUrl?: string | null;
  hideMobileHeader?: boolean;
}) {
  const t = useTranslations("auth");
  const tc = useTranslations("common");
  const tn = useTranslations("nav");
  const ts = useTranslations("socio");
  const ta = useTranslations("admin");
  const router = useRouter();
  const supabase = createClient();
  const [emailDisplay, setEmailDisplay] = useState(email ?? "");
  const [form, setForm] = useState({
    nombre_completo: profile.nombre_completo,
    telefono: profile.telefono ?? "",
    bio: profile.bio ?? "",
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (email) {
      setEmailDisplay(email);
      return;
    }
    const client = createClient();
    client.auth.getUser().then(({ data: { user } }) => {
      if (user?.email) setEmailDisplay(user.email);
    });
  }, [email]);

  const handlePhotoChange = (file: File | null) => {
    setPhoto(file);
  };

  const isBoxOwner = variant === "box_owner";
  const isCoach = variant === "coach";
  const isAthlete = variant === "default";

  const save = async () => {
    setLoading(true);
    setError(null);
    setSaved(false);
    let foto_url = profile.foto_url;

    if (photo) {
      if (isBoxOwner) {
        const result = await uploadBoxLogoViaApi(photo);
        if (result.error) {
          setError(result.error);
          setLoading(false);
          return;
        }
      } else {
        const result = await uploadAvatarForUser(
          supabase,
          profile.user_id,
          photo
        );
        if (result.error) {
          setError(result.error);
          setLoading(false);
          return;
        }
        foto_url = result.url;
      }
    }

    const { error: updateError } = await supabase
      .from("profiles")
      .update(isBoxOwner ? form : { ...form, foto_url })
      .eq("id", profile.id);

    if (updateError) {
      setError(updateError.message);
      setLoading(false);
      return;
    }

    setSaved(true);
    setPhoto(null);
    router.refresh();
    setLoading(false);
  };

  const pageSubtitle =
    subtitle ??
    (isAthlete ? ts("profileSubtitle") : undefined);

  const photoPreview = isBoxOwner ? boxLogoUrl : profile.foto_url;

  const isDirty =
    photo !== null ||
    form.nombre_completo !== profile.nombre_completo ||
    form.telefono !== (profile.telefono ?? "") ||
    form.bio !== (profile.bio ?? "");

  return (
    <div className={isDirty ? "space-y-4 pb-20 md:pb-0" : "space-y-4 pb-2 md:pb-0"}>
      <SocioPageHeader
        title={tn("profile")}
        subtitle={pageSubtitle}
        className={hideMobileHeader ? "hidden md:block" : undefined}
      />

      <div className="rounded-2xl border border-white/10 bg-card/50 p-4 sm:p-5 md:p-6 space-y-4">
        {hideMobileHeader && (
          <div className="md:hidden">
            {!isBoxOwner && (
              <h2 className="text-sm font-bold">{ts("profileSectionTitle")}</h2>
            )}
            {pageSubtitle && (
              <p
                className={
                  isBoxOwner
                    ? "text-xs text-muted-foreground leading-relaxed"
                    : "text-xs text-muted-foreground mt-0.5"
                }
              >
                {pageSubtitle}
              </p>
            )}
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="profile-photo" className="text-xs font-semibold text-foreground/90">
            {isBoxOwner ? ta("boxPhoto") : t("photo")}
          </Label>
          <PhotoUploadInput
            id="profile-photo"
            shape={isBoxOwner ? "square" : "portrait"}
            initialPreview={photoPreview}
            onChange={handlePhotoChange}
            copy={
              isBoxOwner
                ? {
                    placeholder: ta("boxPhotoPlaceholder"),
                    cropHint: ta("boxPhotoHint"),
                    selectLabel: ta("boxPhotoSelect"),
                    changeLabel: ta("boxPhotoChange"),
                    ratioBadge: ta("boxPhotoRatioBadge"),
                    circularPreviewLabel: ta("boxPhotoCircularPreview"),
                  }
                : undefined
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-foreground/90">{t("fullName")}</Label>
          <Input
            className="h-12 rounded-xl"
            value={form.nombre_completo}
            onChange={(e) =>
              setForm({ ...form, nombre_completo: e.target.value })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-foreground/90">{t("email")}</Label>
          <Input
            className="h-12 rounded-xl bg-white/5 text-muted-foreground"
            type="email"
            value={emailDisplay}
            readOnly
            autoComplete="email"
          />
          <p className="text-xs text-muted-foreground">
            {ts("profileEmailHint")}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-foreground/90">{t("phone")}</Label>
          <Input
            className="h-12 rounded-xl"
            type="tel"
            value={form.telefono}
            onChange={(e) =>
              setForm({ ...form, telefono: e.target.value })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-foreground/90">{isBoxOwner ? ta("boxBio") : t("bio")}</Label>
          <Textarea
            className="rounded-xl min-h-[100px]"
            value={form.bio}
            placeholder={
              isCoach
                ? ta("coachBioPlaceholder")
                : isBoxOwner
                  ? ta("boxBioPlaceholder")
                  : t("bioPlaceholder")
            }
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            rows={isCoach || isBoxOwner ? 4 : 3}
          />
          {isCoach && (
            <p className="text-xs text-muted-foreground">
              {ta("coachBioHint")}
            </p>
          )}
          {isBoxOwner && (
            <p className="text-xs text-muted-foreground">
              {ta("boxBioHint")}
            </p>
          )}
        </div>

        {isAthlete && (
          <p className="text-xs text-muted-foreground rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
            {ts("profileLegacyHint")}{" "}
            <Link
              href="/legacy"
              className="font-semibold text-orange-400 underline underline-offset-2"
            >
              Legacy
            </Link>
            {" · "}
            {ts("profileLegacyHintDetail")}
          </p>
        )}

        <div className="space-y-2 pt-2">
          <Button
            onClick={save}
            disabled={loading}
            className="w-full h-12 rounded-xl font-semibold"
          >
            {loading ? tc("loading") : tc("save")}
          </Button>
          {error && <p className="text-sm text-red-400 text-center">{error}</p>}
          {saved && (
            <p className="text-sm text-green-400 text-center">{tc("success")}</p>
          )}
        </div>
      </div>

      {isDirty && (
        <div className="md:hidden fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 right-3 z-30 animate-in slide-in-from-bottom-3 duration-200">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-orange-500/30 bg-[#0d0d0f]/95 px-3.5 py-2.5 shadow-xl shadow-black/60 backdrop-blur-md">
            <p className="text-xs font-medium text-foreground/90 truncate">
              {t("unsavedChanges")}
            </p>
            <Button
              onClick={save}
              disabled={loading}
              className="min-h-11 shrink-0 rounded-xl px-5 font-semibold"
            >
              {loading ? tc("loading") : tc("save")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
