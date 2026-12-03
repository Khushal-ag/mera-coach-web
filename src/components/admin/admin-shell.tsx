"use client";

import { useEffect, useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { ADMIN_SECTIONS } from "@/components/admin/admin-sections";
import { siteConfig } from "@/config/site";
import { useAdminSession } from "@/hooks/use-admin-session";

function navActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { session, logout } = useAdminSession();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const navId = useId();
  // The top bar owns the one "Admin › Section" crumb; page headers show only the title.
  const sectionLabel =
    ADMIN_SECTIONS.find((item) => navActive(pathname, item.href))?.label ??
    "Console";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!session) return null;

  const displayName =
    session.fullName.trim() || session.email.trim() || "Admin";
  const initial = displayName.charAt(0).toUpperCase();

  function signOut() {
    logout();
    router.replace(siteConfig.links.admin);
  }

  return (
    <div className="mc-dash cl-admin">
      <div className="cl-body">
        <a href="#main-content" className="mc-skip">
          Skip to main content
        </a>
        <div
          className={open ? "cl-overlay cl-ov-show" : "cl-overlay"}
          onClick={() => setOpen(false)}
          aria-hidden
        />
        <aside
          className={open ? "cl-sidebar cl-sb-open" : "cl-sidebar"}
          id={navId}
          aria-label="Admin navigation"
        >
          <div className="cl-brand">
            <div className="cl-brand-logo">
              <Image
                src={siteConfig.brand.logoMark}
                alt=""
                width={48}
                height={48}
              />
            </div>
            <div className="cl-brand-info">
              <span className="cl-brand-name">Mera Coach</span>
              <span className="cl-brand-cat">Admin console</span>
            </div>
          </div>
          <div className="cl-sidebar-divider" />
          <nav className="cl-nav" aria-label="Admin">
            {ADMIN_SECTIONS.map((item) => {
              const active = navActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    active ? "cl-nav-link cl-nav-active" : "cl-nav-link"
                  }
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <span className="cl-nav-icon">
                    <i className={`fas ${item.icon}`} aria-hidden />
                  </span>
                  <span className="cl-nav-label">{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="cl-sidebar-footer">
            <button
              type="button"
              className="cl-nav-link cl-logout"
              onClick={signOut}
            >
              <span className="cl-nav-icon">
                <i className="fas fa-sign-out-alt" aria-hidden />
              </span>
              <span className="cl-nav-label">Sign out</span>
            </button>
          </div>
        </aside>
        <div className="cl-main">
          <header className="cl-header cl-admin-bar">
            <button
              type="button"
              className="cl-hamburger"
              aria-label="Toggle navigation"
              aria-expanded={open}
              aria-controls={navId}
              onClick={() => setOpen((value) => !value)}
            >
              <span />
              <span />
              <span />
            </button>
            <div className="cl-admin-crumb">
              <span className="cl-admin-crumb-parent">Admin</span>
              <i
                className="fas fa-chevron-right cl-admin-crumb-sep"
                aria-hidden
              />
              <strong className="cl-admin-crumb-section">{sectionLabel}</strong>
            </div>
            <div className="cl-header-right">
              <div className="cl-admin-who">
                <span className="cl-admin-avatar" aria-hidden>
                  {initial}
                </span>
                <span className="cl-admin-who-copy">
                  <span className="cl-admin-who-name">{displayName}</span>
                  <span className="cl-admin-who-role">Admin</span>
                </span>
              </div>
            </div>
          </header>
          <main
            id="main-content"
            tabIndex={-1}
            className="cl-content outline-none"
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
