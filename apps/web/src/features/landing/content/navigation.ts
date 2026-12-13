export interface PublicSectionNavItem {
  id: string;
  href: string;
  label: string;
}

export const PUBLIC_SECTION_NAV: readonly PublicSectionNavItem[] = [
  { id: "hero", href: "/#hero", label: "Home" },
  { id: "about", href: "/#about", label: "About" },
  { id: "features", href: "/#features", label: "Features" },
  { id: "how-it-works", href: "/#how-it-works", label: "How It Works" },
  { id: "trust", href: "/#trust", label: "Trust & Transparency" },
] as const;

export const PUBLIC_AUTH_LINKS = {
  signIn: { href: "/login", label: "Sign In" },
  getStarted: { href: "/register", label: "Get Started" },
} as const;
