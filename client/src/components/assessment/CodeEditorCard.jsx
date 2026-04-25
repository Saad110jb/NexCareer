import React, { useMemo, useState } from "react";
import Card from "../ui/Card";
import Button from "../ui/Button";
import Editor from "@monaco-editor/react";

export default function CodeEditorCard({ starterCode }) {
  const [code, setCode] = useState(starterCode);
  const [output, setOutput] = useState("Ready for execution...\nRun tests to see output here.");

  const run = async () => {
    // mock run: later connect to backend runner
    setOutput("Running...\n\n✔ Basic checks passed (mock).\n✔ Submit to evaluate on server later.");
  };

  const editorOptions = useMemo(
    () => ({
      minimap: { enabled: false },
      fontSize: 13,
      scrollBeyondLastLine: false,
      wordWrap: "on",
      automaticLayout: true,
    }),
    []
  );

  return (
    <Card className="editorCard">
      <div className="editorTop">
        <div className="muted tiny">solution.py</div>
        <Button variant="primary" onClick={run}>Run</Button>
      </div>

      <div className="editorBody">
        <Editor
          height="100%"
          defaultLanguage="python"
          theme="vs-dark"
          value={code}
          onChange={(v) => setCode(v ?? "")}
          options={editorOptions}
        />
      </div>

      <div className="editorConsole">
        <div className="muted tiny">OUTPUT CONSOLE</div>
        <pre className="consoleText">{output}</pre>
      </div>
    </Card>
  );
}