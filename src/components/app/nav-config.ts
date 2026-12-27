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

/** Mobile tab labels are shorter to fit five across. */
export const MOBILE_LABELS: Record<string, string> = { "/app/coach": "Coach" };

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(`${href}/`);
}
