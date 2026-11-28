'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';

export function Nav() {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  // Account menu: remembers the pathname it opened on, so navigating closes it without an effect.
  const [menuAt, setMenuAt] = useState<string | null>(null);
  const menuOpen = menuAt === pathname;
  const menuRef = useRef<HTMLDivElement>(null);

  const isHome = pathname === '/';
  const isLibrary = pathname === '/games' || pathname.startsWith('/games/');
  const isHall = pathname === '/hall-of-fame';
  const isAbout = pathname === '/about';
  const isAuth = pathname === '/auth';
  const close = () => setOpen(false);

  // Outside click and Escape close the account menu. Listeners exist only while it is open.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuAt(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuAt(null);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <>
      <nav className="av-nav">
        <Link href="/" className="logo">
          <div className="logo-mark"></div>
          <div className="logo-text neon-cyan">
            ARCADE <span className="neon-magenta">VAULT</span>
          </div>
        </Link>
        <div className="links">
          <Link href="/" className={isHome ? 'active' : ''}>
            Home
          </Link>
          <Link href="/games" className={isLibrary ? 'active' : ''}>
            Library
          </Link>
          <Link href="/hall-of-fame" className={isHall ? 'active' : ''}>
            Hall of Fame
          </Link>
          <Link href="/about" className={isAbout ? 'active' : ''}>
            About
          </Link>
        </div>
        <div className="spacer"></div>
        <div className="coin-counter">
          <span className="coin"></span>
          <span>CREDITS · 03</span>
        </div>
        {user ? (
          <div className="account" ref={menuRef}>
            <button
              type="button"
              className="btn ghost auth-btn"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuAt(menuOpen ? null : pathname)}
            >
              {user.name} ▾
            </button>
            {menuOpen && (
              <div className="account-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="btn ghost auth-btn"
                  onClick={() => {
                    setMenuAt(null);
                    void signOut();
                  }}
                >
                  SIGN OUT
                </button>
              </div>
            )}
          </div>
        ) : (
          <Link href="/auth" className="btn auth-btn">
            Sign In
          </Link>
        )}
        <button
          type="button"
          className="btn ghost hamburger"
          onClick={() => setOpen(true)}
          aria-label="Menu"
        >
          ≡
        </button>
      </nav>

      <div className={'av-mobile-backdrop' + (open ? ' open' : '')} onClick={close}></div>
      <aside className={'av-mobile-panel' + (open ? ' open' : '')}>
        <div className="pixel neon-cyan" style={{ fontSize: 11, marginBottom: 16 }}>
          MENU
        </div>
        <Link href="/" className={isHome ? 'active' : ''} onClick={close}>
          Home
        </Link>
        <Link href="/games" className={isLibrary ? 'active' : ''} onClick={close}>
          Library
        </Link>
        <Link href="/hall-of-fame" className={isHall ? 'active' : ''} onClick={close}>
          Hall of Fame
        </Link>
        <Link href="/about" className={isAbout ? 'active' : ''} onClick={close}>
          About
        </Link>
        {user ? (
          <div className="account-mobile">
            <div className="pixel neon-cyan" style={{ fontSize: 10 }}>
              {user.name}
            </div>
            <div className="account-email">{user.email}</div>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                close();
                void signOut();
              }}
            >
              SIGN OUT
            </button>
          </div>
        ) : (
          <Link href="/auth" className={isAuth ? 'active' : ''} onClick={close}>
            Sign In
          </Link>
        )}
        <div style={{ flex: 1 }}></div>
        <div
          className="pixel"
          style={{ fontSize: 9, color: 'var(--ink-faint)', letterSpacing: '0.16em' }}
        >
          CREDITS · 03
        </div>
      </aside>
    </>
  );
}
