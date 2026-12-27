import {
  Bot,
  CalendarCheck,
  Dumbbell,
  HeartPulse,
  LayoutDashboard,
  LineChart,
  Pill,
  Settings,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const PRIMARY_NAV: NavItem[] = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard },
  { href: "/app/training", label: "Training", icon: Dumbbell },
  { href: "/app/nutrition", label: "Nutrition", icon: UtensilsCrossed },
  { href: "/app/progress", label: "Progress", icon: LineChart },
  { href: "/app/coach", label: "AI Coach", icon: Bot },
];

export const SECONDARY_NAV: NavItem[] = [
  { href: "/app/review", label: "Weekly review", icon: CalendarCheck },
  { href: "/app/recovery", label: "Recovery", icon: HeartPulse },
  { href: "/app/supplements", label: "Supplements", icon: Pill },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

/**
 * The phone's bottom tab bar. Recovery (a daily check-in) takes a tab; the
 * coach, used less often, sits in the top bar beside Settings.
 */
export const MOBILE_TABS: NavItem[] = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard },
  { href: "/app/training", label: "Training", icon: Dumbbell },
  { href: "/app/nutrition", label: "Nutrition", icon: UtensilsCrossed },
  { href: "/app/progress", label: "Progress", icon: LineChart },
  { href: "/app/recovery", label: "Recovery", icon: HeartPulse },
];

/** The coach's entry in the phone's top bar. */
export const MOBILE_COACH: NavItem = { href: "/app/coach", label: "Coach", icon: Bot };

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(`${href}/`);
}
