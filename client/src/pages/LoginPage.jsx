import React, { useState } from "react";
import { Mail, Lock } from "lucide-react";
import { motion } from "framer-motion";
import Card from "../components/ui/Card";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";
import Chip from "../components/ui/Chip";
import { useNavigate } from "react-router-dom";

export default function LoginPage() {
  const [email, setEmail] = useState("student.id@nu.edu.pk");
  const [password, setPassword] = useState("password");
  const navigate = useNavigate();

  function onSubmit(e) {
    e.preventDefault();
    // mock: later replace with API call
    navigate("/dashboard");
  }

  return (
    <Card className="authCard">
      <div className="authBrand">
        <div className="authLogo">🎓</div>
        <div className="authTitle">NexCareer</div>
        <div className="authSub">Academic Excellence</div>
      </div>

      <div className="center mt10">
        <Chip tone="success">University Verified</Chip>
      </div>

      <form onSubmit={onSubmit} className="mt16">
        <label className="label">Institutional Email</label>
        <Input
          leftIcon={<Mail size={16} />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="student.id@nu.edu.pk"
        />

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

        <motion.div className="mt16" initial={false}>
          <Button type="submit" className="btnWide">
            Secure Entry →
          </Button>
        </motion.div>
      </form>

      <div className="muted tiny center mt12">Protected by Institutional SSO</div>
    </Card>
  );
}