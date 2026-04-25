import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import Card from "../components/ui/Card";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";

export default function CounselorLoginPage() {
  const [email, setEmail] = useState("advisor@nu.edu.pk");
  const [password, setPassword] = useState("password");
  const navigate = useNavigate();

  const onSubmit = (e) => {
    e.preventDefault();
    // mock login; replace with API later
    navigate("/counselor/monitoring");
  };

  return (
    <Card className="authCard counselorAuthCard">
      <div className="authBrand">
        <div className="authLogo">🎓</div>
        <div className="authTitle">Official Faculty Login</div>
        <div className="authSub">Secure Mentorship Gateway for NexCareer Counselors.</div>
      </div>

      <div className="cVerified mt16">
        <ShieldCheck size={18} />
        <span>Counselor Verified Environment</span>
      </div>

      <form onSubmit={onSubmit} className="mt16">
        <label className="label">University Email</label>
        <Input
          leftIcon={<Mail size={16} />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="advisor@nu.edu.pk"
        />
        <div className="muted tiny mt8">Domain validation required (e.g., @nu.edu.pk)</div>

        <div className="rowBetween mt12">
          <label className="label">Password</label>
          <button type="button" className="linkBtn">Forgot?</button>
        </div>

        <Input
          leftIcon={<Lock size={16} />}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          placeholder="••••••••"
        />

        <motion.div className="mt16">
          <Button type="submit" className="btnWide counselorPrimary">
            Authenticate
          </Button>
        </motion.div>
      </form>

      <div className="divider mt16" />
      <div className="muted tiny center mt12">
        Protected by highly restricted academic firewall.<br />
        Unauthorized access is strictly monitored.
      </div>
    </Card>
  );
}