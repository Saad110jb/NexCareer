import React, { useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Search, Settings, LogOut, X } from "lucide-react";
import { useAuth } from "./App";

export function cx(...arr) {
  return arr.filter(Boolean).join(" ");
}

export function Card({ className = "", children }) {
  return <div className={cx("card", className)}>{children}</div>;
}

export function Button({ className = "", variant = "primary", ...props }) {
  return (
    <motion.button
      className={cx("btn", `btn-${variant}`, className)}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.98 }}
      {...props}
    />
  );
}

export function IconButton({ className = "", ...props }) {
  return (
    <motion.button
      className={cx("iconBtn", className)}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.98 }}
      {...props}
    />
  );
}

export function Input({ className = "", left, ...props }) {
  return (
    <div className={cx("inputWrap", className)}>
      {left ? <span className="inputLeft">{left}</span> : null}
      <input className="input" {...props} />
    </div>
  );
}

export function Chip({ tone = "neutral", className = "", children }) {
  return <span className={cx("chip", `chip-${tone}`, className)}>{children}</span>;
}

export function ProgressRing({ value = 0, size = 56 }) {
  const v = Math.max(0, Math.min(100, value));
  const style = useMemo(
    () => ({
      width: size,
      height: size,
      background: `conic-gradient(var(--green) ${v * 3.6}deg, rgba(15,23,42,0.10) 0deg)`,
    }),
    [v, size]
  );

  return (
    <div className="ring" style={style}>
      <div className="ringInner">
        <div className="ringText">{v}%</div>
      </div>
    </div>
  );
}

export function Page({ children }) {
  return (
    <motion.div
      className="page"
      initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={{ opacity: 0, y: 10, filter: "blur(4px)" }}
      transition={{ duration: 0.28, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

export function Shell({ accent = "blue", brandSub, title, navItems, rightPane, children }) {
  const auth = useAuth();
  const [mobileNav, setMobileNav] = useState(false);

  return (
    <div className={cx("shell", `accent-${accent}`)}>
      <aside className="side">
        <div className="brand">
          <div className="brandMark">N</div>
          <div>
            <div className="brandName">NexCareer</div>
            <div className="brandSub">{brandSub}</div>
          </div>
        </div>

        <nav className="nav">
          {navItems.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              className={({ isActive }) => cx("navItem", isActive && "navItemActive")}
              end={false}
            >
              <span className="navIcon">{it.icon}</span>
              <span className="navLabel">{it.label}</span>
              <span className="navGlow" />
            </NavLink>
          ))}
        </nav>

        <div className="sideBottom">
          <Button variant="ghost" className="sideAction" onClick={auth.logout}>
            <LogOut size={18} /> Logout
          </Button>
        </div>
      </aside>

      <div className="main">
        <header className="top">
          <div className="topLeft">
            <button className="hamburger" onClick={() => setMobileNav(true)} aria-label="Menu">
              <span />
              <span />
              <span />
            </button>
            <div className="topTitle">
              <div className="topH">{title}</div>
              <div className="topSub">High-trust academic platform • real-time insights</div>
            </div>
          </div>

          <div className="topRight">
            <div className="searchWrap">
              <Search size={16} />
              <input className="search" placeholder="Search..." />
            </div>
            <IconButton aria-label="Notifications">
              <Bell size={18} />
            </IconButton>
            <IconButton aria-label="Settings">
              <Settings size={18} />
            </IconButton>
            <div className="avatar" title="User">U</div>
          </div>
        </header>

        <div className="contentGrid">
          <main className="content">{children}</main>
          {rightPane ? <aside className="rightPane">{rightPane}</aside> : null}
        </div>
      </div>

      {/* mobile drawer nav */}
      <AnimatePresence>
        {mobileNav && (
          <>
            <motion.div
              className="mOverlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNav(false)}
            />
            <motion.aside
              className="mDrawer"
              initial={{ x: -320 }}
              animate={{ x: 0 }}
              exit={{ x: -320 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <div className="mTop">
                <div className="brand">
                  <div className="brandMark">N</div>
                  <div>
                    <div className="brandName">NexCareer</div>
                    <div className="brandSub">{brandSub}</div>
                  </div>
                </div>
                <IconButton onClick={() => setMobileNav(false)} aria-label="Close">
                  <X size={18} />
                </IconButton>
              </div>

              <nav className="nav">
                {navItems.map((it) => (
                  <NavLink
                    key={it.to}
                    to={it.to}
                    className={({ isActive }) => cx("navItem", isActive && "navItemActive")}
                    onClick={() => setMobileNav(false)}
                  >
                    <span className="navIcon">{it.icon}</span>
                    <span className="navLabel">{it.label}</span>
                    <span className="navGlow" />
                  </NavLink>
                ))}
              </nav>

              <div className="sideBottom">
                <Button variant="ghost" className="sideAction" onClick={auth.logout}>
                  <LogOut size={18} /> Logout
                </Button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}