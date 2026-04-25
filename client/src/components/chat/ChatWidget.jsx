import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Card from "../ui/Card";
import Button from "../ui/Button";
import Input from "../ui/Input";
import { MessageSquare, Send, X } from "lucide-react";

export default function ChatWidget() {
  const [open, setOpen] = useState(true);
  const [text, setText] = useState("");

  const send = () => {
    setText("");
    // later: send to backend / AI
  };

  return (
    <>
      <div className="fab">
        <button className="fabBtn" onClick={() => setOpen((v) => !v)} aria-label="Chat">
          <MessageSquare size={18} />
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            className="chatDock"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2 }}
          >
            <Card className="chatCard">
              <div className="chatTop">
                <div className="chatTitle">NexAI Guide</div>
                <button className="iconBtn" onClick={() => setOpen(false)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>

              <div className="chatBody">
                <div className="chatBubble">
                  Hello! I noticed you're looking at the Data Scientist path. Would you like me to recommend a project to improve your SQL skills?
                </div>
              </div>

              <div className="chatInputRow">
                <Input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Ask about your career path..."
                />
                <Button onClick={send} className="iconOnly" variant="primary" aria-label="Send">
                  <Send size={16} />
                </Button>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}