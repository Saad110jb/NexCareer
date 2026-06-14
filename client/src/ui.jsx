import React, { useMemo, useState, useEffect, useCallback } from "react";
import { NavLink } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Search, Settings, LogOut, X, Inbox, Loader, Users } from "lucide-react";
import { useAuth } from "./App";
import { api } from "./services/api";

export function cx(...arr) {
  return arr.filter(Boolean).join(" ");
}

export function Spinner({ size = 24, className = "" }) {
  return (
    <Loader
      size={size}
      className={cx("spinner", className)}
      style={{ animation: "spin 1s linear infinite" }}
    />
  );
}

export function Skeleton({ className = "", width, height, style }) {
  return (
    <div
      className={cx("skeleton", className)}
      style={{ width, height, ...style }}
    />
  );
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

  // Notifications State
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationsList, setNotificationsList] = useState([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [notifSearch, setNotifSearch] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);

  // Real-time toast state
  const [lastNotificationId, setLastNotificationId] = useState(null);
  const [activeToast, setActiveToast] = useState(null);

  // Settings State
  const [showSettings, setShowSettings] = useState(false);
  const [settingsData, setSettingsData] = useState({
    AUDIT_ALERTS: true,
    NEW_ELECTIVES: true,
    ASSESSMENT_ALERTS: true,
    COUNSELOR_ALERTS: true,
    SYSTEM_ALERTS: true,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const fetchNotifications = useCallback(async (searchQuery = "") => {
    try {
      const data = await api.notifications.list({ search: searchQuery });
      setNotificationsList(data);
      const unread = data.filter(n => !n.isRead);
      setUnreadCount(unread.length);

      if (!searchQuery) {
        if (unread.length > 0) {
          const latestId = unread[0]._id;
          setLastNotificationId(prevId => {
            if (prevId && prevId !== latestId) {
              setActiveToast({
                id: latestId,
                message: unread[0].message,
                type: unread[0].type,
                priority: unread[0].priority || "MEDIUM"
              });
            }
            return latestId;
          });
        } else {
          setLastNotificationId("none");
        }
      }
    } catch (err) {
      console.error("Failed to load notifications:", err.message);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(() => {
      fetchNotifications();
    }, 15000); // Poll every 15s
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  useEffect(() => {
    if (activeToast) {
      const timer = setTimeout(() => {
        setActiveToast(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [activeToast]);

  // Handle Search Input in Notifications popover
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchNotifications(notifSearch);
    }, 400); // 400ms debounce
    return () => clearTimeout(delayDebounceFn);
  }, [notifSearch, fetchNotifications]);

  const handleMarkAsRead = async (notif) => {
    if (!notif.isRead) {
      try {
        await api.notifications.markAsRead(notif._id);
        setNotificationsList(prev => prev.map(n => n._id === notif._id ? { ...n, isRead: true } : n));
        setUnreadCount(c => Math.max(0, c - 1));
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await api.notifications.markAllAsRead();
      setNotificationsList(prev => prev.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error(err);
    }
  };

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
            
            <IconButton aria-label="Notifications" onClick={() => { setShowNotifications(true); fetchNotifications(); }} style={{ position: "relative" }}>
              <Bell size={18} />
              {unreadCount > 0 && (
                <span style={{
                  position: "absolute", top: "2px", right: "2px",
                  width: "14px", height: "14px", borderRadius: "50%",
                  background: "#ef4444", border: "2px solid var(--background, #fff)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "9px", color: "#fff", fontWeight: "700"
                }}>
                  {unreadCount}
                </span>
              )}
            </IconButton>

            <IconButton aria-label="Settings" onClick={async () => {
              setShowSettings(true);
              setSavingSettings(true);
              try {
                const data = await api.profile.getSettings();
                setSettingsData(data);
              } catch (err) {
                console.error("Failed to load settings:", err);
              } finally {
                setSavingSettings(false);
              }
            }}>
              <Settings size={18} />
            </IconButton>
            <div className="avatar" title="User">{auth.role ? auth.role.substr(0, 1) : "U"}</div>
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

      {/* Settings Modal */}
      {showSettings && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)",
          display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000
        }}>
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            style={{
              background: "#fff", border: "1px solid rgba(0,0,0,0.08)",
              borderRadius: "16px", padding: "24px", width: "100%", maxWidth: "450px",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)"
            }}
          >
            <div className="rowBetween" style={{ marginBottom: "20px" }}>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "700" }}>Notification Settings</h3>
              <button onClick={() => setShowSettings(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)" }}>
                <X size={18} />
              </button>
            </div>

            {savingSettings ? (
              <div style={{ display: "flex", justifyContent: "center", padding: "40px" }}>
                <Loader size={24} style={{ animation: "spin 1s linear infinite", color: "#6366f1" }} />
              </div>
            ) : (
              <div className="stack" style={{ gap: "16px" }}>
                {auth.role === "SUPER_ADMIN" && (
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}>
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: "600" }}>Audit Event Notifications</div>
                      <div className="muted" style={{ fontSize: "11px" }}>Receive real-time alerts for system audit logs.</div>
                    </div>
                    <input type="checkbox" checked={!!settingsData.AUDIT_ALERTS}
                      onChange={e => setSettingsData(prev => ({ ...prev, AUDIT_ALERTS: e.target.checked }))} />
                  </label>
                )}

                {auth.role === "STUDENT" && (
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}>
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: "600" }}>New Electives Sync</div>
                      <div className="muted" style={{ fontSize: "11px" }}>Get notified when Udemy/Coursera recommendations are added.</div>
                    </div>
                    <input type="checkbox" checked={!!settingsData.NEW_ELECTIVES}
                      onChange={e => setSettingsData(prev => ({ ...prev, NEW_ELECTIVES: e.target.checked }))} />
                  </label>
                )}

                {(auth.role === "STUDENT" || auth.role === "ADMIN") && (
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}>
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: "600" }}>Assessment Alerts</div>
                      <div className="muted" style={{ fontSize: "11px" }}>Get alerted when AI coding quizzes or test assignments are ready.</div>
                    </div>
                    <input type="checkbox" checked={!!settingsData.ASSESSMENT_ALERTS}
                      onChange={e => setSettingsData(prev => ({ ...prev, ASSESSMENT_ALERTS: e.target.checked }))} />
                  </label>
                )}

                {auth.role === "COUNSELOR" && (
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}>
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: "600" }}>Counselor Interventions</div>
                      <div className="muted" style={{ fontSize: "11px" }}>Get notified when student intelligence profiles require reviews.</div>
                    </div>
                    <input type="checkbox" checked={!!settingsData.COUNSELOR_ALERTS}
                      onChange={e => setSettingsData(prev => ({ ...prev, COUNSELOR_ALERTS: e.target.checked }))} />
                  </label>
                )}

                <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}>
                  <div>
                    <div style={{ fontSize: "13px", fontWeight: "600" }}>System Updates</div>
                    <div className="muted" style={{ fontSize: "11px" }}>Receive administrative broadcasts and server alerts.</div>
                  </div>
                  <input type="checkbox" checked={!!settingsData.SYSTEM_ALERTS}
                    onChange={e => setSettingsData(prev => ({ ...prev, SYSTEM_ALERTS: e.target.checked }))} />
                </label>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "16px" }}>
                  <Button variant="ghost" onClick={() => setShowSettings(false)}>Cancel</Button>
                  <Button onClick={async () => {
                    setSavingSettings(true);
                    try {
                      await api.profile.updateSettings(settingsData);
                      setShowSettings(false);
                    } catch (err) {
                      alert("Failed to save settings: " + err.message);
                    } finally {
                      setSavingSettings(false);
                    }
                  }}>Save Preferences</Button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* Notifications Inbox Modal */}
      {showNotifications && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)",
          display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000
        }}>
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            style={{
              background: "#fff", border: "1px solid rgba(0,0,0,0.08)",
              borderRadius: "16px", padding: "24px", width: "100%", maxWidth: "550px",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)"
            }}
          >
            <div className="rowBetween" style={{ marginBottom: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "700" }}>Notifications Inbox</h3>
                <Chip tone="neutral">{unreadCount} unread</Chip>
              </div>
              <button onClick={() => setShowNotifications(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)" }}>
                <X size={18} />
              </button>
            </div>

            {/* Search Input Box */}
            <div style={{
              position: "relative", marginBottom: "16px", background: "rgba(0,0,0,0.03)",
              border: "1px solid rgba(0,0,0,0.06)", borderRadius: "10px", padding: "8px 12px",
              display: "flex", alignItems: "center", gap: "8px"
            }}>
              <Search size={16} color="var(--muted)" />
              <input
                value={notifSearch}
                onChange={e => setNotifSearch(e.target.value)}
                placeholder="Search alerts by keyword..."
                style={{
                  background: "none", border: "none", outline: "none", width: "100%",
                  fontSize: "13px", color: "var(--text)"
                }}
              />
              {notifSearch && (
                <button onClick={() => setNotifSearch("")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)" }}>
                  <X size={14} />
                </button>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "12px" }}>
              <button
                onClick={handleMarkAllAsRead}
                disabled={unreadCount === 0}
                style={{
                  background: "none", border: "none", cursor: unreadCount === 0 ? "not-allowed" : "pointer",
                  color: "#6366f1", fontSize: "12px", fontWeight: "600", padding: 0
                }}
              >
                Mark all as read
              </button>
            </div>

            <div style={{ maxHeight: "350px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
              {notificationsList.length === 0 ? (
                <div style={{
                  padding: "40px 16px", textAlign: "center", color: "var(--muted)",
                  background: "rgba(0,0,0,0.01)", border: "1px dashed rgba(0,0,0,0.06)", borderRadius: "8px"
                }}>
                  <Inbox size={24} style={{ marginBottom: "8px", opacity: 0.5 }} />
                  <div style={{ fontSize: "13px" }}>No notifications matching search found.</div>
                </div>
              ) : (
                notificationsList.map(notif => {
                  const dateStr = new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  return (
                    <div
                      key={notif._id}
                      onClick={() => handleMarkAsRead(notif)}
                      style={{
                        padding: "12px 14px", borderRadius: "10px",
                        border: "1px solid rgba(0,0,0,0.05)",
                        background: notif.isRead ? "rgba(0,0,0,0.01)" : "rgba(99,102,241,0.04)",
                        transition: "all 0.15s", cursor: "pointer",
                        display: "flex", flexDirection: "column", gap: "4px"
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                        <div style={{
                          fontSize: "13px", color: "var(--text)",
                          fontWeight: notif.isRead ? "500" : "700"
                        }}>
                          {notif.message}
                        </div>
                        {!notif.isRead && (
                          <span style={{
                            width: "8px", height: "8px", borderRadius: "50%",
                            background: "#6366f1", flexShrink: 0, marginTop: "4px"
                          }} />
                        )}
                      </div>
                      <div className="muted" style={{ fontSize: "10px", display: "flex", justifyContent: "space-between" }}>
                        <span>Type: {notif.type}</span>
                        <span>{dateStr}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16px" }}>
              <Button onClick={() => setShowNotifications(false)}>Close</Button>
            </div>
          </motion.div>
        </div>
      )}
      {/* Real-time Toast Popup Alert */}
      <AnimatePresence>
        {activeToast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ duration: 0.25 }}
            style={{
              position: "fixed", top: "24px", right: "24px", zIndex: 9999,
              background: "rgba(255, 255, 255, 0.85)", backdropFilter: "blur(12px)",
              border: "1px solid rgba(99, 102, 241, 0.18)", borderRadius: "12px",
              boxShadow: "0 10px 25px -5px rgba(99,102,241,0.15), 0 8px 10px -6px rgba(0,0,0,0.05)",
              padding: "16px", width: "100%", maxWidth: "340px",
              display: "flex", gap: "12px", alignItems: "flex-start"
            }}
          >
            <div style={{
              width: "28px", height: "28px", borderRadius: "8px",
              background: activeToast.priority === "HIGH" ? "rgba(239,68,68,0.08)" : "rgba(99,102,241,0.08)",
              border: activeToast.priority === "HIGH" ? "1px solid rgba(239,68,68,0.18)" : "1px solid rgba(99,102,241,0.18)",
              display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
            }}>
              <Bell size={14} color={activeToast.priority === "HIGH" ? "#ef4444" : "#6366f1"} />
            </div>
            
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", color: "#6366f1", marginBottom: "4px" }}>
                New Alert
              </div>
              <div style={{ fontSize: "13px", color: "var(--text, #1e293b)", fontWeight: "600", lineHeight: "1.4" }}>
                {activeToast.message}
              </div>
            </div>
            
            <button
              onClick={() => setActiveToast(null)}
              style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted, #94a3b8)", padding: 0 }}
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}