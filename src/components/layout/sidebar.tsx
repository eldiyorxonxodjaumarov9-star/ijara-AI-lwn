"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { cn } from "@/lib/utils";
import {
  getIndustryNavigation,
  INTEGRATIONS_HREF,
} from "@/config/industry-navigation";
import { BrandLogo } from "@/components/brand-logo";
import { WorkspaceStatusBadge } from "@/components/subscription/workspace-status-badge";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/language-context";
import { useLiveDebtCount } from "@/hooks/use-live-debt-count";
import { usePlanFeatures } from "@/hooks/use-plan-features";

function isNavActive(
  href: string,
  pathname: string,
  searchParams: URLSearchParams,
  hasIntegrationsItem = false
) {
  const [path, query = ""] = href.split("?");
  if (!path) return false;
  if (pathname !== path && !pathname.startsWith(`${path}/`)) return false;
  if (!query) {
    if (path === "/settings" && searchParams.get("section") === "lessor") {
      return false;
    }
    if (
      path === "/settings" &&
      hasIntegrationsItem &&
      searchParams.get("tab") === "integrations"
    ) {
      return false;
    }
    return pathname === path || pathname.startsWith(`${path}/`);
  }
  const required = new URLSearchParams(query);
  for (const [k, v] of required.entries()) {
    if (searchParams.get(k) !== v) return false;
  }
  return true;
}

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, workspace } = useAuth();
  const { t } = useLanguage();
  const liveDebtCount = useLiveDebtCount();
  const { hasFeature } = usePlanFeatures();
  const navigation = getIndustryNavigation(workspace?.industry);
  const hasIntegrationsItem = navigation.some((section) =>
    section.items.some((item) => item.href === INTEGRATIONS_HREF)
  );

  return (
    <div className="app-sidebar flex h-full flex-col">
      <div className="border-b border-white/10 px-6 py-4 max-lg:pr-14">
        <Link href="/" onClick={onNavigate} title="Asosiy sayt">
          <BrandLogo className="[&_span]:text-slate-50 [&_.text-primary]:text-sky-400 [&_>div]:bg-sky-500 [&_>div]:text-white [&_>div]:shadow-none" />
        </Link>
        {workspace && (
          <div className="mt-3 space-y-1.5">
            <p className="truncate text-xs font-medium text-slate-300">
              {workspace.workspaceName}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <WorkspaceStatusBadge workspace={workspace} />
              {workspace.status === "DEMO" && !workspace.isInternal && (
                <span className="text-[11px] text-amber-200/80">Demo rejim</span>
              )}
            </div>
            {workspace.status === "DEMO" &&
              workspace.demoEndsAt &&
              !workspace.isInternal && (
                <p className="text-[11px] text-slate-500">
                  Demo muddati:{" "}
                  {new Intl.DateTimeFormat("uz-UZ", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }).format(new Date(workspace.demoEndsAt))}{" "}
                  gacha
                </p>
              )}
          </div>
        )}
      </div>

      <nav className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-3 py-5">
        {navigation.map((section) => {
          const items = section.items.filter((item) => {
            if (item.roles && !(user?.role && item.roles.includes(user.role))) {
              return false;
            }
            if (item.feature && !hasFeature(item.feature)) {
              return false;
            }
            return true;
          });
          if (items.length === 0) return null;
          return (
            <div key={section.labelKey}>
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                {t(section.labelKey)}
              </p>
              <ul className="space-y-1">
                {items.map((item) => {
                  const title = item.label ?? t(item.titleKey);
                  if (item.comingSoon) {
                    return (
                      <li key={`soon-${title}`}>
                        <span
                          aria-disabled="true"
                          title={`${title} — tez orada`}
                          className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 max-lg:min-h-11"
                        >
                          <item.icon className="size-4 shrink-0" />
                          <span className="min-w-0 flex-1 truncate">{title}</span>
                          <span className="ml-auto shrink-0 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                            Tez orada
                          </span>
                        </span>
                      </li>
                    );
                  }
                  const active = isNavActive(
                    item.href,
                    pathname,
                    searchParams,
                    hasIntegrationsItem
                  );
                  const debtsLabel =
                    item.href === "/debts" && liveDebtCount > 0
                      ? `${title}, ${liveDebtCount} ta`
                      : title;
                  const linkClassName = cn(
                    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 max-lg:min-h-11",
                    active
                      ? "bg-sky-500/15 text-sky-100 shadow-[0_0_24px_rgb(56_189_248_/_0.12)] ring-1 ring-sky-400/30"
                      : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                  );
                  const linkBody = (
                    <>
                      <item.icon
                        className={cn(
                          "size-4 shrink-0 transition-colors",
                          active && "text-sky-300"
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate">{title}</span>
                      {item.href === "/debts" && liveDebtCount > 0 && (
                        <span
                          className="ml-auto flex size-5 shrink-0 items-center justify-center rounded-full bg-rose-500/90 text-[10px] font-bold leading-none text-white"
                          aria-hidden="true"
                        >
                          {liveDebtCount > 99 ? "99+" : liveDebtCount}
                        </span>
                      )}
                    </>
                  );
                  // Full document navigation so /robotrent* hits the external rewrite proxy.
                  if (item.href.startsWith("/robotrent")) {
                    return (
                      <li key={item.href}>
                        <a
                          href={item.href}
                          onClick={onNavigate}
                          aria-label={debtsLabel}
                          title={debtsLabel}
                          className={linkClassName}
                        >
                          {linkBody}
                        </a>
                      </li>
                    );
                  }
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-label={debtsLabel}
                        title={debtsLabel}
                        className={linkClassName}
                      >
                        {linkBody}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="rounded-xl border border-sky-400/20 bg-sky-500/10 p-3 text-xs text-slate-300">
          <p className="font-semibold text-sky-200">{t("sidebar.pro")}</p>
          <p className="mt-1 text-slate-400">{t("sidebar.proDesc")}</p>
        </div>
      </div>
    </div>
  );
}

export function DesktopSidebar() {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-white/10 lg:block">
      <div className="fixed inset-y-0 left-0 w-64 border-r border-white/10">
        <Suspense fallback={null}>
          <SidebarContent />
        </Suspense>
      </div>
    </aside>
  );
}
