"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import {
  LayoutDashboard,
  Users,
  UserCog,
  User,
  Calendar,
  CreditCard,
  BarChart3,
  Dumbbell,
  LogOut,
  Trophy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { LanguageSwitcher } from "./language-switcher";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "@/i18n/routing";
import { APP_CONFIG } from "@/lib/config/app-config";

const coachLinks = [
  { href: "/admin/clases", icon: Calendar, key: "classes" },
  { href: "/admin/mis-atletas", icon: Users, key: "athletes" },
  { href: "/admin/mi-perfil", icon: User, key: "profile" },
] as const;

const links = [
  { href: "/admin/dashboard", icon: LayoutDashboard, key: "dashboard" },
  { href: "/admin/usuarios", icon: Users, key: "users" },
  { href: "/admin/coaches", icon: UserCog, key: "coaches" },
  { href: "/admin/clases", icon: Calendar, key: "classes" },
  { href: "/admin/ranking", icon: Trophy, key: "ranking" },
  { href: "/admin/planes", icon: CreditCard, key: "plans" },
  { href: "/admin/estadisticas", icon: BarChart3, key: "stats" },
  { href: "/admin/mi-perfil", icon: User, key: "profile" },
] as const;

export function AdminSidebar({
  isCoach = false,
  brandLabel,
  boxLogoUrl = null,
  showAthronLink = false,
}: {
  isCoach?: boolean;
  brandLabel?: string;
  boxLogoUrl?: string | null;
  showAthronLink?: boolean;
}) {
  const t = useTranslations("nav");
  const ta = useTranslations("auth");
  const tat = useTranslations("athronAdmin");
  const pathname = usePathname();
  const router = useRouter();
  const brand = brandLabel ?? APP_CONFIG.BRAND_NAME;

  const visibleLinks = isCoach ? coachLinks : links;

  const logout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <aside className="hidden md:flex sticky top-0 h-screen w-64 shrink-0 flex-col border-r border-white/10 bg-card/60 backdrop-blur-sm">
      <div className="shrink-0 px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          {boxLogoUrl ? (
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-black/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={boxLogoUrl}
                alt={brand}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl brand-gradient shadow-sm">
              <Dumbbell className="h-5 w-5 text-white" aria-hidden />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-black text-sm tracking-wider uppercase brand-text truncate">
              {brand}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {isCoach ? "Coach" : "Admin"}
            </p>
          </div>
        </div>
      </div>
      <nav
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
        aria-label={t("mainNavAria")}
      >
        {visibleLinks.map(({ href, icon: Icon, key }) => {
          const isActive =
            pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "bg-primary/14 text-primary font-semibold ring-1 ring-inset ring-primary/25"
                  : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
              )}
            >
              {isActive && (
                <span
                  className="absolute left-1 top-2 bottom-2 w-1 rounded-full bg-primary"
                  aria-hidden
                />
              )}
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">{t(key)}</span>
            </Link>
          );
        })}
        {showAthronLink && (
          <Link
            href="/admin-athron/dashboard"
            className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-primary/90 hover:bg-primary/10 border border-primary/25 mt-3 min-h-11 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Dumbbell className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">{tat("platformPanel")}</span>
          </Link>
        )}
      </nav>
      <div className="shrink-0 p-4 border-t border-white/10 space-y-2">
        <LanguageSwitcher />
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-muted-foreground hover:bg-red-500/10 hover:text-red-300 transition-colors min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden />
          <span className="truncate">{ta("logout")}</span>
        </button>
      </div>
    </aside>
  );
}
