"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, Menu, Moon, Sun, X } from "lucide-react";
import { RoutstrMark } from "@/components/RoutstrMark";
import { useTheme } from "@/app/contexts/ThemeContext";
import "@/components/layout/shell.css";

type NavLink = { title: string; href: string; note?: string; external?: boolean };

export const CHAT_URL = "https://chat.routstr.com";
export const DOCS_URL = "https://docs.routstr.com";
export const GITHUB_URL = "https://github.com/Routstr";

const primary: NavLink[] = [
  { title: "Models", href: "/models" },
  { title: "Providers", href: "/providers" },
  { title: "Prices", href: "/prices" },
  { title: "Stats", href: "/stats" },
  { title: "Docs", href: DOCS_URL, external: true },
];

const more: NavLink[] = [
  { title: "Book access", href: "/book", note: "Start in minutes, no account" },
  { title: "Hosted Daemon", href: "https://github.com/Routstr/routstrd-remote", note: "One daemon for a team", external: true },
  { title: "Top-Up", href: "/topup", note: "Fund an API key" },
  { title: "Capabilities", href: "/capabilities", note: "What Routstr can do" },
  { title: "Blog", href: "/blog", note: "Guides and release notes" },
  { title: "Roadmap", href: "/roadmap", note: "What comes next" },
];

function Item({ link, className, current, onClick }: { link: NavLink; className?: string; current?: boolean; onClick?: () => void }) {
  const body = (
    <>
      {link.title}
      {link.note && <span>{link.note}</span>}
    </>
  );
  return link.external ? (
    <a href={link.href} className={className} onClick={onClick}>
      {body}
    </a>
  ) : (
    <Link prefetch={false} href={link.href} className={className} aria-current={current ? "page" : undefined} onClick={onClick}>
      {body}
    </Link>
  );
}

export default function Header({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLElement>(null);
  const close = () => setOpen(false);
  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    trigger.current = event.currentTarget;
    setOpen((value) => !value);
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const anchor = trigger.current;
    const menu = panel.current;
    if (!anchor || !menu) return;
    root.current?.style.setProperty("--more", `${anchor.offsetLeft - 18}px`);
    const links = Array.from(menu.querySelectorAll<HTMLElement>("a, button")).filter((el) => el.offsetWidth);
    links[0]?.focus({ preventScroll: true });
    const dismiss = (event: Event) => {
      if (!anchor.contains(event.target as Node) && !menu.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || (event.key === "Tab" && event.shiftKey && document.activeElement === links[0])) {
        event.preventDefault();
        close();
        anchor.focus();
      }
    };
    const layout = matchMedia("(min-width: 960px)");
    layout.addEventListener("change", close);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      layout.removeEventListener("change", close);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  return (
    <header ref={root} className="hd" data-scrolled={scrolled || undefined} data-open={open || undefined}>
      <div className="hd-bar">
        <Link prefetch={false} href="/" className="hd-brand" onClick={close}>
          <RoutstrMark />
          routstr
        </Link>

        <nav className="hd-nav" aria-label="Main">
          {primary.map((link) => (
            <Item key={link.href} link={link} className="hd-link" current={pathname.startsWith(link.href)} />
          ))}
          <button
            type="button"
            className="hd-link"
            aria-expanded={open}
            aria-controls={open ? "site-menu" : undefined}
            onClick={toggle}
          >
            More <ChevronDown />
          </button>
        </nav>

        <a href={GITHUB_URL} className="hd-link hd-quiet">
          GitHub
        </a>
        <button
          type="button"
          className="hd-icon hd-theme"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to the light theme" : "Switch to the dark theme"}
        >
          {theme === "dark" ? <Sun /> : <Moon />}
        </button>
        <Link prefetch={false} href="/routstrd" className="hd-pill" onClick={close}>
          Get routstrd <ArrowRight strokeWidth={1.5} />
        </Link>
        <noscript><a className="hd-icon" href="#site-links" aria-label="Site links"><Menu /></a></noscript>
        <button
          type="button"
          className="hd-icon hd-menu"
          aria-expanded={open}
          aria-label={open ? "Close the menu" : "Open the menu"}
          aria-controls={open ? "site-menu" : undefined}
          onClick={toggle}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>

      {open && (
        <nav id="site-menu" ref={panel} className="hd-panel" aria-label="More links">
          <div className="hd-panel-phone">
            <a href={CHAT_URL}>Start chatting</a>
            <a href={GITHUB_URL}>GitHub</a>
            {primary.map((link) => (
              <Item key={link.href} link={link} onClick={close} current={pathname.startsWith(link.href)} />
            ))}
          </div>
          {children}
          {more.map((link) => (
            <Item key={link.href} link={link} onClick={close} current={pathname.startsWith(link.href)} />
          ))}
          <div className="hd-panel-phone">
            <button type="button" onClick={toggleTheme}>
              {theme === "dark" ? "Light theme" : "Dark theme"}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
