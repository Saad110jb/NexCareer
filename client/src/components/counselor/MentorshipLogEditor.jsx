import React, { useRef, useState } from "react";
import Card from "../ui/Card";
import Button from "../ui/Button";

export default function MentorshipLogEditor({ onSave }) {
  const ref = useRef(null);
  const [saving, setSaving] = useState(false);

  const cmd = (c) => document.execCommand(c);

  const save = async () => {
    setSaving(true);
    // mock save
    await new Promise((r) => setTimeout(r, 450));
    setSaving(false);
    onSave?.(ref.current?.innerHTML ?? "");
  };

  return (
    <Card className="cardPad">
      <div className="cardTitle">Mentorship Logs</div>

      <div className="rteToolbar mt12">
        <button className="rteBtn" type="button" onClick={() => cmd("bold")}><b>B</b></button>
        <button className="rteBtn" type="button" onClick={() => cmd("italic")}><i>I</i></button>
        <button className="rteBtn" type="button" onClick={() => cmd("underline")}><u>U</u></button>
        <button className="rteBtn" type="button" onClick={() => cmd("insertUnorderedList")}>• List</button>
      </div>

      <div
        ref={ref}
        className="rteArea mt10"
        contentEditable
        suppressContentEditableWarning
      >
        Add your mentorship notes here...
      </div>

      <div className="rteFooter mt12">
        <button className="btn btn-outline" type="button">Cancel</button>
        <Button className="cSaveBtn" onClick={save} disabled={saving}>
          {saving ? "Saving..." : "Save Profile Log"}
        </Button>
      </div>
    </Card>
  );
}