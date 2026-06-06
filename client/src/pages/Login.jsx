import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, GraduationCap, ShieldCheck, UserCog, UserRoundCheck, Mail, Lock } from "lucide-react";
import { Button, Input, Chip } from "../ui";
import { useAuth } from "../App";

const roles = [
  { key: "STUDENT", label: "Student", icon: <GraduationCap size={18} /> },
  { key: "COUNSELOR", label: "Counselor", icon: <UserRoundCheck size={18} /> },
  { key: "ADMIN", label: "Admin", icon: <UserCog size={18} /> },
  { key: "SUPER_ADMIN", label: "Super Admin", icon: <ShieldCheck size={18} /> },
];

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303C33.652 32.657 29.216 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
      <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 16.108 19.001 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4c-7.682 0-14.354 4.338-17.694 10.691z"/>
      <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.197l-6.19-5.238C29.19 35.091 26.715 36 24 36c-5.195 0-9.62-3.319-11.282-7.946l-6.52 5.022C9.505 39.556 16.227 44 24 44z"/>
      <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.207-2.231 4.083-4.094 5.326l.003-.002 6.19 5.238C36.971 39.177 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
    </svg>
  );
}

export default function Login() {
  const auth = useAuth();

  const [role, setRole] = useState("STUDENT");

  // Canva-like flow: first show providers, then email form
  const [mode, setMode] = useState("providers"); // "providers" | "email"
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState("saad@cfd.nu.edu.pk");
  const [pass, setPass] = useState("password123");
  const [name, setName] = useState("Muhammad Saad");
  
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRoleChange = (selectedRole) => {
    setRole(selectedRole);
    if (!isRegistering) {
      if (selectedRole === "STUDENT") {
        setEmail("saad@cfd.nu.edu.pk");
        setPass("password123");
      } else if (selectedRole === "ADMIN") {
        setEmail("admin@nu.edu.pk");
        setPass("password123");
      } else if (selectedRole === "COUNSELOR") {
        setEmail("advisor@nu.edu.pk");
        setPass("password123");
      } else if (selectedRole === "SUPER_ADMIN") {
        setEmail("superadmin@nu.edu.pk");
        setPass("password123");
      }
    }
  };

  const selected = useMemo(() => roles.find((r) => r.key === role), [role]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (isRegistering) {
        if (role !== "STUDENT" && role !== "ADMIN") {
          throw new Error("Only student and admin registration is currently open.");
        }
        await auth.register(name, email, pass, role);
      } else {
        await auth.login(email, pass);
      }
    } catch (err) {
      setError(err.message || "Authentication failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleMockLogin = () => {
    setError("");
    auth.loginAs(role);
  };

  return (
    <div className="nxLoginRoot">
      <div className="nxLoginBg" />

      <div className="nxLoginShell">
        {/* LEFT: Canva-style marketing panel */}
        <motion.aside
          className="nxLoginLeft"
          initial={{ opacity: 0, x: -18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <div className="nxLoginBrand">
            <div className="nxLogo">N</div>
            <div>
              <div className="nxBrandName">NexCareer</div>
              <div className="nxBrandSub">Academic Excellence</div>
            </div>
          </div>

          <motion.h1
            className="nxHeroTitle"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05, duration: 0.45 }}
          >
            AI‑guided pathways that feel personal.
          </motion.h1>

          <motion.p
            className="nxHeroSub"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12, duration: 0.45 }}
          >
            Career GPS, elective intelligence, and skill assessment—built for real academic workflows.
          </motion.p>

          <div className="nxTiles">
            {[
              { title: "Career GPS", sub: "Top matches + next steps", tone: "info" },
              { title: "Electives", sub: "AI recommendations + safety net", tone: "success" },
              { title: "Assessment Lab", sub: "Code tasks + skill radar", tone: "neutral" },
            ].map((t, i) => (
              <motion.div
                key={t.title}
                className="nxTile"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18 + i * 0.07, duration: 0.4, ease: "easeOut" }}
                whileHover={{ y: -2 }}
              >
                <div className="nxTileTop">
                  <div className="nxTileTitle">{t.title}</div>
                  <Chip tone={t.tone}>{t.tone.toUpperCase()}</Chip>
                </div>
                <div className="nxTileSub">{t.sub}</div>
              </motion.div>
            ))}
          </div>

          <div className="nxFootNote">
            <span className="nxDot" />
            Secure by design • Role-based access • Audit-friendly
          </div>
        </motion.aside>

        {/* RIGHT: Canva-style auth card */}
        <motion.main
          className="nxLoginRight"
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <div className="nxAuthCard">
            <div className="nxAuthHeader">
              <div className="nxAuthTitle">{isRegistering ? "Sign up" : "Log in"}</div>
              <div className="nxAuthSubtitle">
                {isRegistering 
                  ? "Create a student account with your institutional email."
                  : "Use your institutional account to continue."}
              </div>
            </div>

            {/* Role selector (for your multi-role app) */}
            {!isRegistering && (
              <div className="nxRoleBlock">
                <div className="nxRoleLabel">Account type</div>
                <div className="nxRoleRow">
                  {roles.map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      className={`nxRolePill ${role === r.key ? "nxRolePillActive" : ""}`}
                      onClick={() => handleRoleChange(r.key)}
                      title={r.label}
                    >
                      <span className="nxRoleIcon">{r.icon}</span>
                      <span className="nxRoleText">{r.label}</span>
                    </button>
                  ))}
                </div>

                <div className="nxRoleHint">
                  <Chip tone="success">{selected?.label} environment verified</Chip>
                </div>
              </div>
            )}

            {error && (
              <div className="errorBanner" style={{
                background: "rgba(239, 68, 68, 0.1)",
                border: "1px solid rgba(239, 68, 68, 0.2)",
                color: "#ef4444",
                padding: "10px 14px",
                borderRadius: "8px",
                fontSize: "13px",
                marginBottom: "16px",
                fontWeight: "500"
              }}>
                ⚠ {error}
              </div>
            )}

            <AnimatePresence mode="wait">
              {mode === "providers" ? (
                <motion.div
                  key="providers"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.22 }}
                >
                  <div className="nxProviderStack">
                    <Button
                      className="nxProviderBtn"
                      variant="outline"
                      onClick={handleMockLogin}
                      type="button"
                      disabled={loading}
                    >
                      <span className="nxProviderIcon"><GoogleIcon /></span>
                      Mock Login (offline bypass)
                      <span className="nxProviderArrow"><ArrowRight size={16} /></span>
                    </Button>

                    <Button
                      className="nxProviderBtn"
                      variant="outline"
                      onClick={() => {
                        setIsRegistering(false);
                        setMode("email");
                      }}
                      type="button"
                      disabled={loading}
                    >
                      <span className="nxProviderIcon"><Mail size={18} /></span>
                      Continue with email
                      <span className="nxProviderArrow"><ArrowRight size={16} /></span>
                    </Button>
                  </div>

                  <div className="nxLegal">
                    By continuing, you agree to our <a href="#">Terms</a> and acknowledge our <a href="#">Privacy Policy</a>.
                  </div>
                </motion.div>
              ) : (
                <motion.form
                  key="email"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.22 }}
                  onSubmit={handleAuthSubmit}
                >
                  {isRegistering && (
                    <>
                      <label className="label">Full Name</label>
                      <Input
                        left={<UserRoundCheck size={16} />}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="John Doe"
                        required
                        disabled={loading}
                      />
                      <div className="mt12" />

                      <div style={{ marginBottom: "12px" }}>
                        <label className="label">Register as</label>
                        <div className="nxRoleRow" style={{ marginTop: "4px" }}>
                          <button
                            type="button"
                            className={`nxRolePill ${role === "STUDENT" ? "nxRolePillActive" : ""}`}
                            onClick={() => setRole("STUDENT")}
                            disabled={loading}
                          >
                            <span className="nxRoleText">Student</span>
                          </button>
                          <button
                            type="button"
                            className={`nxRolePill ${role === "ADMIN" ? "nxRolePillActive" : ""}`}
                            onClick={() => setRole("ADMIN")}
                            disabled={loading}
                          >
                            <span className="nxRoleText">Admin</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  <label className="label">
                    {role === "SUPER_ADMIN" ? "Super Admin email" : "Institutional email"}
                  </label>
                  <Input
                    left={<Mail size={16} />}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@nu.edu.pk"
                    required
                    disabled={loading}
                  />

                  {role === "SUPER_ADMIN" && (
                    <div style={{ marginTop: "8px", marginBottom: "12px" }}>
                      <span className="label" style={{ display: "block", fontSize: "11px", color: "rgba(11,18,32,0.6)", marginBottom: "6px" }}>
                        Quick Select Account:
                      </span>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          type="button"
                          className={`nxRolePill ${email === "superadmin@nu.edu.pk" ? "nxRolePillActive" : ""}`}
                          onClick={() => {
                            setEmail("superadmin@nu.edu.pk");
                            setPass("password123");
                          }}
                          style={{
                            padding: "6px 12px",
                            fontSize: "12px",
                            borderRadius: "20px",
                            display: "flex",
                            alignItems: "center",
                            height: "auto",
                            border: email === "superadmin@nu.edu.pk" ? "1px solid #22c55e" : "1px solid rgba(11,18,32,0.1)"
                          }}
                        >
                          superadmin@nu.edu.pk
                        </button>
                        <button
                          type="button"
                          className={`nxRolePill ${email === "dev-root@nexcareer.com" ? "nxRolePillActive" : ""}`}
                          onClick={() => {
                            setEmail("dev-root@nexcareer.com");
                            setPass("password123");
                          }}
                          style={{
                            padding: "6px 12px",
                            fontSize: "12px",
                            borderRadius: "20px",
                            display: "flex",
                            alignItems: "center",
                            height: "auto",
                            border: email === "dev-root@nexcareer.com" ? "1px solid #22c55e" : "1px solid rgba(11,18,32,0.1)"
                          }}
                        >
                          dev-root@nexcareer.com
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="rowBetween mt12">
                    <label className="label">Password</label>
                    {!isRegistering && (
                      <button className="linkBtn" type="button">Forgot?</button>
                    )}
                  </div>

                  <Input
                    left={<Lock size={16} />}
                    type="password"
                    value={pass}
                    onChange={(e) => setPass(e.target.value)}
                    placeholder="••••••••"
                    required
                    disabled={loading}
                  />

                  <Button className="btnWide mt16" type="submit" disabled={loading}>
                    {loading ? "Processing..." : isRegistering ? (role === "ADMIN" ? "Register Admin →" : "Register Student →") : "Log in →"}
                  </Button>

                  <button
                    className="nxBack"
                    type="button"
                    onClick={() => {
                      setError("");
                      setMode("providers");
                    }}
                    disabled={loading}
                  >
                    ← Back
                  </button>
                </motion.form>
              )}
            </AnimatePresence>

            <div className="nxBottomHint">
              {role === "SUPER_ADMIN" ? (
                <span style={{ color: "rgba(11,18,32,0.5)", fontSize: "12px" }}>
                  Super Admin credentials are managed internally.
                </span>
              ) : isRegistering ? (
                <>
                  Already have an account?{" "}
                  <a href="#" onClick={(e) => {
                    e.preventDefault();
                    setError("");
                    setIsRegistering(false);
                    setMode("email");
                  }}>Log in instead</a>
                </>
              ) : (
                <>
                  New here?{" "}
                  <a href="#" onClick={(e) => {
                    e.preventDefault();
                    setError("");
                    setIsRegistering(true);
                    setRole(role === "ADMIN" ? "ADMIN" : "STUDENT");
                    setMode("email");
                  }}>Create account</a>
                </>
              )}
            </div>
          </div>
        </motion.main>
      </div>
    </div>
  );
}