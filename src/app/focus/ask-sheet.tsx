import { useRef, useState } from "react";
import type { PracticeSession, Round } from "../../domain/types";
import { ASK_QUESTIONS, buildAskContext, formatAskPrompt, type AskQuestionId } from "../../intelligence/ask-pin";
import type { FocusState } from "../../intelligence/focus-store";
import { Button, Segmented } from "../ui/primitives";
import { Sheet } from "../ui/sheet";

const questions = Object.entries(ASK_QUESTIONS).map(([id, label]) => ({ id: id as AskQuestionId, label }));

export function AskSheet({ rounds, sessions, focus, onClose }: {
  rounds: readonly Round[]; sessions: readonly PracticeSession[]; focus: FocusState; onClose: () => void;
}) {
  const [question, setQuestion] = useState<AskQuestionId>("break-80");
  const [generatedAt] = useState(() => new Date());
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "manual">("idle");
  const preview = useRef<HTMLTextAreaElement>(null);
  const prompt = formatAskPrompt(buildAskContext(question, rounds, sessions, focus, generatedAt));

  async function copy() {
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setStatus("manual");
      return;
    }
    setStatus("copied");
    window.open("https://chatgpt.com/", "_blank", "noopener");
  }

  return <Sheet title="Ask ChatGPT" className="focus-sheet focus-ask-sheet" onClose={onClose}>
    <div className="focus-questions"><Segmented label="Choose a question" options={questions} value={question} onChange={(value) => { setQuestion(value); setStatus("idle"); }} /></div>
    <label className="focus-preview-label" htmlFor="focus-ask-preview">Context preview</label>
    <textarea id="focus-ask-preview" ref={preview} className="focus-preview" readOnly value={prompt} spellCheck={false} />
    <p className="focus-secondary">Only these results are shared. Nothing is sent by Pin.</p>
    <div className="focus-actions">
      <Button onClick={() => void copy()} disabled={status === "copying"}>Copy and open ChatGPT</Button>
      {(status === "copied" || status === "manual") && <a className="focus-link" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT</a>}
    </div>
    <p role="status" className="focus-secondary">{status === "copied" ? "Copied" : status === "manual" ? "Copy the selected text, then open ChatGPT." : ""}</p>
  </Sheet>;
}
