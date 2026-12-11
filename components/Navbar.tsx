// components/Navbar.tsx
"use client";

import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { signOut, useSession } from "next-auth/react";
import {
  IconBackhoe,
  IconBuilding,
  IconClock,
  IconFileText,
  IconFolder,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconListDetails,
  IconLogout,
  IconMap2,
  IconMenu2,
  IconSatellite,
  IconSettings,
  IconUser,
  IconUsers,
  IconX,
} from "@tabler/icons-react";
import { IS_DEV } from "@/lib/constants";

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string; stroke?: number }>;
};

const MAIN_ITEMS: NavItem[] = [
  { href: "/avtaler", label: "Avtaler", icon: IconListDetails },
  { href: "/prosjekter", label: "Prosjekter", icon: IconFolder },
  { href: "/dokumenter", label: "Dokumenter", icon: IconFileText },
  { href: "/maskiner", label: "Maskiner", icon: IconBackhoe },
  { href: "/kart", label: "Kart", icon: IconMap2 },
];

// Only shown for admins
const ADMIN_ITEMS: NavItem[] = [
  { href: "/brukere", label: "Brukere", icon: IconUsers },
  { href: "/kunder", label: "Kunder", icon: IconBuilding },
  { href: "/aktivitet", label: "Aktivitet", icon: IconClock },
  { href: "/katalog", label: "Katalog", icon: IconSettings },
  { href: "/telemetri", label: "Telemetri", icon: IconSatellite },
];

const PROFILE_HREF = "/profil";
const LOGO_SRC = "/bjugstad-logos/horizontal/White.png";
const DRAWER_ID = "mobilmeny";

const SURFACE = "bg-gradient-to-b from-[#001a4d] via-[#002c6d] to-[#1c1464]";
const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-white/70";

/**
 * The left margin that keeps a page clear of the desktop sidebar: the
 * sidebar's two widths (w-56 / w-16). It changes in one step when the sidebar
 * is folded or opened, so a page with a large table or a map is laid out once.
 * Only the sidebar itself slides, and it lies on top of the page while it does.
 */
export function sidebarOffsetClass(collapsed: boolean) {
  return collapsed ? "md:ml-16" : "md:ml-56";
}

/*
 * One row of the sidebar: a 40 px square that holds the icon, then the label.
 * The square is as wide as the row is when the sidebar is folded, so the icon
 * stays where it is and only the label is cut off.
 */
const ROW_BASE = `relative flex w-full shrink-0 cursor-pointer items-center rounded-lg pr-3 text-sm font-medium transition-colors duration-150 ${FOCUS_RING}`;
// A little taller in the phone menu, where the rows are pressed with a finger.
const ROW = `${ROW_BASE} h-10 md:h-9`;
const ROW_IDLE = "text-slate-300 hover:bg-white/[0.08] hover:text-white";
// The white bar sits at the sidebar's edge, in the 12 px of padding left of the row.
const ROW_ACTIVE =
  "bg-white/[0.14] text-white before:absolute before:-left-3 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-full before:bg-white";
const ICON_SLOT = "flex h-10 w-10 shrink-0 items-center justify-center md:h-9";

function labelClass(rail: boolean) {
  // The icon has 10 px of its square to its right; -ml-0.5 brings the text to 8 px from the icon.
  return `-ml-0.5 min-w-0 flex-1 overflow-hidden whitespace-nowrap text-left transition-opacity duration-150 motion-reduce:transition-none ${
    rail ? "opacity-0" : "opacity-100"
  }`;
}

/** "Kari Nordmann" gives "KN"; one name gives one letter. */
function initialsOf(name: string | null | undefined) {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const first = Array.from(words[0])[0] ?? "";
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] ?? "" : "";
  return (first + last).toUpperCase();
}

type TipHandlers = {
  onMouseEnter?: (event: MouseEvent<HTMLElement>) => void;
  onMouseLeave?: () => void;
  onFocus?: (event: FocusEvent<HTMLElement>) => void;
  onBlur?: () => void;
};

type SidebarBodyProps = {
  /** Folded down to the icons. */
  rail: boolean;
  isAdmin: boolean;
  userName: string | null;
  pathname: string;
  pendingHref: string | null;
  onLinkClick: (event: MouseEvent<HTMLAnchorElement>, href: string, isCurrent: boolean) => void;
  onSignOut: () => void;
  /** Left out where the sidebar cannot be folded (the phone menu). */
  onToggle?: () => void;
  /** What a row needs to show its name beside the folded sidebar. */
  tipFor: (label: string) => TipHandlers;
};

/** Everything under the logo. The desktop sidebar and the phone menu show the same. */
function SidebarBody({ rail, isAdmin, userName, pathname, pendingHref, onLinkClick, onSignOut, onToggle, tipFor }: SidebarBodyProps) {
  const stateOf = (href: string) => {
    const isCurrent = pathname === href || pathname.startsWith(`${href}/`);
    // While another tab is loading, that tab is the highlighted one.
    return { isCurrent, active: pendingHref ? pendingHref === href : isCurrent };
  };

  const renderItems = (items: NavItem[]) =>
    items.map(({ href, label, icon: ItemIcon }) => {
      const { isCurrent, active } = stateOf(href);
      return (
        <Link
          key={href}
          href={href}
          onClick={(event) => onLinkClick(event, href, isCurrent)}
          aria-current={active ? "page" : undefined}
          className={`${ROW} ${active ? ROW_ACTIVE : ROW_IDLE}`}
          {...tipFor(label)}
        >
          <span className={ICON_SLOT}>
            <ItemIcon className="h-5 w-5" stroke={1.75} />
          </span>
          <span className={labelClass(rail)}>{label}</span>
        </Link>
      );
    });

  const profile = stateOf(PROFILE_HREF);
  const initials = initialsOf(userName);
  const ToggleIcon = rail ? IconLayoutSidebarLeftExpand : IconLayoutSidebarLeftCollapse;
  const toggleLabel = rail ? "Vis meny" : "Skjul meny";

  return (
    <>
      <nav
        aria-label="Hovedmeny"
        className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden px-3 py-3 md:gap-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {renderItems(MAIN_ITEMS)}

        {isAdmin && (
          <div role="group" aria-label="Administrasjon" className="flex flex-col gap-1 md:gap-0.5">
            {/* The heading, which becomes a thin line when the sidebar is folded. */}
            <div className="relative mt-2 flex h-7 shrink-0 items-center">
              <span
                className={`overflow-hidden whitespace-nowrap px-[10px] text-[11px] font-semibold uppercase tracking-[0.08em] text-white/50 transition-opacity duration-150 motion-reduce:transition-none ${
                  rail ? "opacity-0" : "opacity-100"
                }`}
              >
                Administrasjon
              </span>
              <span
                aria-hidden="true"
                className={`absolute inset-x-2 top-1/2 h-px bg-white/15 transition-opacity duration-150 motion-reduce:transition-none ${
                  rail ? "opacity-100" : "opacity-0"
                }`}
              />
            </div>
            {renderItems(ADMIN_ITEMS)}
          </div>
        )}
      </nav>

      {(IS_DEV || onToggle) && (
        <div className="flex shrink-0 flex-col gap-2 px-3 pb-2 pt-1">
          {IS_DEV && (
            <div className="overflow-hidden whitespace-nowrap rounded-md bg-yellow-400 py-1 text-center text-[11px] font-bold tracking-wide text-black">
              {rail ? "DEV" : "DEV MODE"}
            </div>
          )}
          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              aria-label={toggleLabel}
              aria-expanded={!rail}
              className={`${ROW} ${ROW_IDLE}`}
              {...tipFor(toggleLabel)}
            >
              <span className={ICON_SLOT}>
                <ToggleIcon className="h-5 w-5" stroke={1.75} />
              </span>
              <span className={labelClass(rail)}>{toggleLabel}</span>
            </button>
          )}
        </div>
      )}

      {/* The signed-in user: the way to the profile page, and out. */}
      <div className="flex shrink-0 flex-col gap-1 border-t border-white/10 px-3 py-2 md:gap-0.5">
        <Link
          href={PROFILE_HREF}
          onClick={(event) => onLinkClick(event, PROFILE_HREF, profile.isCurrent)}
          aria-label="Min profil"
          aria-current={profile.active ? "page" : undefined}
          className={`${ROW_BASE} h-11 ${profile.active ? ROW_ACTIVE : ROW_IDLE}`}
          {...tipFor("Min profil")}
        >
          <span className="flex h-11 w-10 shrink-0 items-center justify-center">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white ring-1 ring-inset ring-white/25">
              {initials || <IconUser className="h-[18px] w-[18px]" stroke={1.75} />}
            </span>
          </span>
          <span className={`${labelClass(rail)} flex flex-col justify-center pl-1.5 leading-tight`}>
            {userName ? (
              <>
                <span className="truncate text-[13px] font-semibold text-white">{userName}</span>
                <span className="truncate text-xs font-normal text-white/60">Min profil</span>
              </>
            ) : (
              <span className="truncate">Min profil</span>
            )}
          </span>
        </Link>

        <button type="button" onClick={onSignOut} className={`${ROW} ${ROW_IDLE}`} {...tipFor("Logg ut")}>
          <span className={ICON_SLOT}>
            <IconLogout className="h-5 w-5" stroke={1.75} />
          </span>
          <span className={labelClass(rail)}>Logg ut</span>
        </button>
      </div>
    </>
  );
}

type ResponsiveNavProps = {
  /** The tab that was clicked and is still loading. It is shown as the active tab right away. */
  pendingHref?: string | null;
  /** Called when the user clicks a tab that is not already open. */
  onNavigate?: (href: string) => void;
  /** On a wide screen: the sidebar is folded down to a narrow strip of icons. */
  collapsed?: boolean;
  /** Called when the user folds or opens the sidebar. */
  onToggleCollapsed?: () => void;
};

const NO_TIP: TipHandlers = {};

export default function ResponsiveNav({
  pendingHref = null,
  onNavigate,
  collapsed = false,
  onToggleCollapsed,
}: ResponsiveNavProps) {
  const pathname = usePathname();
  const { data } = useSession();
  const isAdmin = data?.user?.role === "super_admin";
  const userName = data?.user?.name?.trim() || null;

  // The phone menu.
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  // The name of the row under the pointer, shown beside the folded sidebar.
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);

  const closeDrawer = () => {
    setDrawerOpen(false);
    menuButtonRef.current?.focus();
  };

  useEffect(() => {
    if (!drawerOpen) return;
    const wide = window.matchMedia("(min-width: 768px)");
    const close = () => setDrawerOpen(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      // Tab goes round inside the menu while it is open, not on to the page behind it.
      const drawer = drawerRef.current;
      const stops = drawer?.querySelectorAll<HTMLElement>("a[href], button");
      if (!drawer || !stops || stops.length === 0) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      const focused = document.activeElement;
      const outside = !drawer.contains(focused);
      if (event.shiftKey && (outside || focused === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outside || focused === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    // The menu belongs to the narrow layout: it closes if the window grows out of it.
    const onWidth = () => {
      if (wide.matches) close();
    };
    document.addEventListener("keydown", onKeyDown);
    wide.addEventListener("change", onWidth);
    const overflowBefore = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      wide.removeEventListener("change", onWidth);
      document.body.style.overflow = overflowBefore;
    };
  }, [drawerOpen]);

  const handleLinkClick = (event: MouseEvent<HTMLAnchorElement>, href: string, isCurrent: boolean) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
      return;
    }

    setDrawerOpen(false);
    setTip(null);
    if (!isCurrent) {
      onNavigate?.(href);
    }
  };

  const handleSignOut = () => {
    void signOut({ callbackUrl: "/login" });
  };

  const showTip = (label: string, element: HTMLElement) => {
    const box = element.getBoundingClientRect();
    setTip({ label, top: box.top + box.height / 2 });
  };
  const hideTip = () => setTip(null);
  const railTipFor = (label: string): TipHandlers => ({
    onMouseEnter: (event) => showTip(label, event.currentTarget),
    onMouseLeave: hideTip,
    // Only when the keyboard put the focus there: a click already has the pointer on the row.
    onFocus: (event) => {
      if (event.currentTarget.matches(":focus-visible")) showTip(label, event.currentTarget);
    },
    onBlur: hideTip,
  });
  const noTipFor = () => NO_TIP;

  const handleToggle = onToggleCollapsed
    ? () => {
        setTip(null);
        onToggleCollapsed();
      }
    : undefined;

  const logo = (className: string): ReactNode => (
    <Image src={LOGO_SRC} alt="Bjugstad" width={101} height={40} className={className} priority />
  );

  return (
    <>
      {/* Phone: the bar at the top. Its height is what app/(main)/kart/kart-layout.ts subtracts. */}
      <header className={`relative flex h-[4.25rem] items-center justify-center text-white md:hidden ${SURFACE}`}>
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Åpne meny"
          aria-expanded={drawerOpen}
          aria-controls={DRAWER_ID}
          className={`absolute left-3 flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-white/10 ${FOCUS_RING}`}
        >
          <IconMenu2 className="h-6 w-6" />
        </button>
        <Link href="/" aria-label="Gå til startsiden" className={`rounded-md ${FOCUS_RING}`}>
          {logo("h-9 w-auto")}
        </Link>
      </header>

      {/* Wide screens: the sidebar, which folds down to a strip of icons. --app-top: see app/globals.css. */}
      <aside
        className={`hidden md:fixed md:bottom-0 md:left-0 md:top-[var(--app-top)] md:z-40 md:flex md:flex-col md:transition-[width] md:duration-200 md:ease-out motion-reduce:transition-none ${SURFACE} ${
          collapsed ? "md:w-16" : "md:w-56"
        }`}
      >
        {/* The logo is 101 px wide; folded, only its mark (the first 42 px) is shown. */}
        <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-[11px]">
          <Link
            href="/"
            aria-label="Gå til startsiden"
            className={`block overflow-hidden rounded-md transition-[width] duration-200 ease-out motion-reduce:transition-none ${FOCUS_RING} ${
              collapsed ? "w-[42px]" : "w-[101px]"
            }`}
          >
            {logo("h-10 w-auto max-w-none")}
          </Link>
        </div>

        <SidebarBody
          rail={collapsed}
          isAdmin={isAdmin}
          userName={userName}
          pathname={pathname}
          pendingHref={pendingHref}
          onLinkClick={handleLinkClick}
          onSignOut={handleSignOut}
          onToggle={handleToggle}
          tipFor={collapsed ? railTipFor : noTipFor}
        />

        {collapsed && tip && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-[4.5rem] z-10 -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg ring-1 ring-white/10"
            style={{ top: tip.top }}
          >
            {tip.label}
          </div>
        )}
      </aside>

      {/* Phone: the menu that slides in over the page. */}
      <div
        aria-hidden="true"
        onClick={closeDrawer}
        className={`fixed inset-0 z-40 bg-slate-900/50 transition-opacity duration-200 motion-reduce:transition-none md:hidden ${
          drawerOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        ref={drawerRef}
        id={DRAWER_ID}
        role="dialog"
        aria-modal="true"
        aria-label="Meny"
        inert={!drawerOpen}
        className={`fixed bottom-0 left-0 top-[var(--app-top)] z-50 flex w-64 max-w-[85vw] flex-col shadow-2xl transition-transform duration-200 ease-out motion-reduce:transition-none md:hidden ${SURFACE} ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 pl-[11px] pr-3">
          {logo("h-10 w-auto")}
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeDrawer}
            aria-label="Lukk meny"
            className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10 ${FOCUS_RING}`}
          >
            <IconX className="h-6 w-6" />
          </button>
        </div>

        <SidebarBody
          rail={false}
          isAdmin={isAdmin}
          userName={userName}
          pathname={pathname}
          pendingHref={pendingHref}
          onLinkClick={handleLinkClick}
          onSignOut={handleSignOut}
          tipFor={noTipFor}
        />
      </div>
    </>
  );
}
