"use client";
import { CodeEditor, CodeText } from "./code-editor";

export function TerminalEditor({
  id,
  label,
  language,
  value,
  onChange,
  onExecute,
  disabled,
}: {
  id: string;
  label: string;
  language: "shell" | "sql";
  value: string;
  onChange: (value: string) => void;
  onExecute: () => void;
  disabled: boolean;
}) {
  return (
    <div
      className={`beginner-terminal-editor ${language === "shell" ? "is-shell" : "is-sql"}`}
      onKeyDownCapture={(event) => {
        if (
          language === "shell" &&
          event.key === "Enter" &&
          !event.shiftKey &&
          !event.nativeEvent.isComposing
        ) {
          event.preventDefault();
          event.stopPropagation();
          if (!disabled) onExecute();
        }
      }}
    >
      <CodeEditor
        id={id}
        label={label}
        filename="Terminal"
        language={language}
        value={value}
        onChange={onChange}
        onExecute={onExecute}
        disabled={disabled}
      />
    </div>
  );
}

export function CommandExample({
  source,
  language,
}: {
  source: string;
  language: "shell" | "sql";
}) {
  return (
    <div className="beginner-command-example">
      <div className="code-editor-header">
        <span>따라 입력하세요</span>
        <span>{language === "shell" ? "Bash" : "SQL"}</span>
      </div>
      <div className="beginner-example-code">
        <span className="beginner-example-gutter" aria-hidden="true">
          {source.split("\n").map((_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </span>
        <pre>
          <code>
            <CodeText source={source} language={language} />
          </code>
        </pre>
      </div>
    </div>
  );
}
