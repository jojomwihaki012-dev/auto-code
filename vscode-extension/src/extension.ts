import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import { WebSocketServer, WebSocket } from "ws";

let wss: WebSocketServer | null = null;
let isPaused = false;
let isStopped = false;
let currentWpm = 45; // Normal: 45 WPM (Slow: 25, Fast: 65)
// Human Mode settings, shared with the web IDE over the bridge
// (see src/lib/humanTyping.ts and src/lib/keyboardAutomation.ts).
// When Human Mode is off the extension applies text instantly.
// Typo rate matches the web typer: ~1–2% of letters, always corrected.
let humanModeEnabled = true;
let currentTypoRate = 0.015;

const TYPO_NEIGHBOURS: Record<string, string[]> = {
  a: ["s", "q", "z"],
  e: ["w", "r", "d"],
  i: ["u", "o", "k"],
  o: ["i", "p", "l"],
  s: ["a", "d", "w", "z"],
  t: ["r", "y", "g"],
};

function pickTypoChar(ch: string): string | null {
  const neighbours = TYPO_NEIGHBOURS[ch.toLowerCase()];
  if (!neighbours) return null;
  const picked = neighbours[Math.floor(Math.random() * neighbours.length)];
  return ch === ch.toUpperCase() ? picked.toUpperCase() : picked;
}

function delayForChar(ch: string, wpm: number): number {
  const baseMs = Math.round(12000 / Math.max(10, wpm)); // ~266ms at 45 WPM
  let ms = baseMs * (0.8 + Math.random() * 0.4);
  if (ch === " ") ms += baseMs * 0.3;
  else if (ch === "\n") ms += baseMs * 1.4;
  else if (ch === "{" || ch === "}" || ch === ";") ms += baseMs * 1.2;
  return Math.round(ms);
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function activate(context: vscode.ExtensionContext) {
  const startServer = () => {
    if (wss) {
      vscode.window.showInformationMessage(
        "CodeBona Bridge is already running on ws://127.0.0.1:4545"
      );
      return;
    }

    wss = new WebSocketServer({ host: "127.0.0.1", port: 4545 });

    wss.on("connection", (ws: WebSocket) => {
      vscode.window.setStatusBarMessage("$(plug) CodeBona AI Connected", 4000);

      ws.on("message", async (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type: "open" | "type" | "writeFile" | "pause" | "resume" | "stop" | "setSpeed" | "humanSettings" | "key";
            filePath?: string;
            text?: string;
            content?: string;
            wpm?: number;
            enabled?: boolean;
            typoRate?: number;
            typingDisplay?: "invisible" | "visible";
            key?: "save" | "undo" | "find" | "enter";
          };

          if (msg.type === "pause") {
            isPaused = true;
            return;
          }
          if (msg.type === "resume") {
            isPaused = false;
            return;
          }
          if (msg.type === "stop") {
            isStopped = true;
            isPaused = false;
            return;
          }
          if (msg.type === "setSpeed" && typeof msg.wpm === "number") {
            currentWpm = msg.wpm;
            return;
          }
          // Human Mode settings from the web IDE — same speed and typo
          // rate as the in-browser editor, so VS Code types identically.
          if (msg.type === "humanSettings") {
            if (typeof msg.enabled === "boolean") humanModeEnabled = msg.enabled;
            if (typeof msg.wpm === "number") currentWpm = msg.wpm;
            if (typeof msg.typoRate === "number") currentTypoRate = msg.typoRate;
            // msg.typingDisplay is accepted (web IDE shares it) but
            // deliberately unused: the extension has no "Human
            // typing" pill or live indicators of its own to hide.
            return;
          }
          // Single user-like key actions from the keyboard-automation
          // layer (Ctrl+S, Ctrl+Z, Ctrl+F, Enter).
          if (msg.type === "key" && msg.key) {
            const editor = vscode.window.activeTextEditor;
            if (msg.key === "save") {
              await vscode.commands.executeCommand("workbench.action.files.save");
            } else if (msg.key === "undo" && editor) {
              await vscode.commands.executeCommand("undo");
            } else if (msg.key === "find") {
              await vscode.commands.executeCommand("actions.find");
            } else if (msg.key === "enter" && editor) {
              const pos = editor.selection.active;
              await editor.edit((editBuilder) => {
                editBuilder.insert(pos, "\n");
              });
            }
            return;
          }

          const workspaceFolder =
            vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
          if (!workspaceFolder) return;

          if (msg.type === "open" && msg.filePath) {
            isStopped = false;
            const targetPath = path.join(workspaceFolder, msg.filePath);
            fs.mkdirSync(path.dirname(targetPath), { recursive: true });
            fs.writeFileSync(targetPath, "", "utf-8");
            const doc = await vscode.workspace.openTextDocument(targetPath);
            await vscode.window.showTextDocument(doc, { preview: false });
          } else if (msg.type === "writeFile" && msg.filePath && typeof msg.content === "string") {
            isStopped = false;
            const targetPath = path.join(workspaceFolder, msg.filePath);
            fs.mkdirSync(path.dirname(targetPath), { recursive: true });
            fs.writeFileSync(targetPath, "", "utf-8");
            const doc = await vscode.workspace.openTextDocument(targetPath);
            const editor = await vscode.window.showTextDocument(doc, { preview: false });

            const fullText = msg.content;
            if (!humanModeEnabled) {
              // Human Mode off: apply instantly, as the web IDE does.
              const endPos = editor.document.lineAt(editor.document.lineCount - 1).range.end;
              await editor.edit((editBuilder) => {
                editBuilder.insert(endPos, fullText);
              });
              ws.send(JSON.stringify({ type: "progress", filePath: msg.filePath, percent: 100 }));
              return;
            }
            for (let i = 0; i < fullText.length; i++) {
              if (isStopped) break;
              while (isPaused && !isStopped) {
                await sleep(150);
              }
              if (isStopped) break;

              const ch = fullText[i];
              // Rare realistic typo, always corrected: type a neighbouring
              // key, pause, delete it with Backspace, then type the
              // correct character. Final text is always exactly correct.
              const typo =
                /^[a-zA-Z]$/.test(ch) && Math.random() < currentTypoRate
                  ? pickTypoChar(ch)
                  : null;
              if (typo) {
                const typoPos = editor.document.lineAt(editor.document.lineCount - 1).range.end;
                await editor.edit((editBuilder) => {
                  editBuilder.insert(typoPos, typo);
                });
                await sleep(140 + Math.random() * 180);
                const delPos = editor.document.lineAt(editor.document.lineCount - 1).range.end;
                const delStart = delPos.translate(0, -1);
                await editor.edit((editBuilder) => {
                  editBuilder.delete(new vscode.Range(delStart, delPos));
                });
              }

              const lastLine = editor.document.lineCount - 1;
              const endPos = editor.document.lineAt(lastLine).range.end;
              await editor.edit((editBuilder) => {
                editBuilder.insert(endPos, ch);
              });
              editor.revealRange(new vscode.Range(endPos, endPos));

              if (i % 5 === 0 || i === fullText.length - 1) {
                const percent = Math.round(((i + 1) / fullText.length) * 100);
                ws.send(JSON.stringify({ type: "progress", filePath: msg.filePath, percent }));
              }
              await sleep(delayForChar(ch, currentWpm));
            }
          } else if (msg.type === "type" && typeof msg.text === "string") {
            const editor = vscode.window.activeTextEditor;
            if (!editor) return;
            const lastLine = editor.document.lineCount - 1;
            const endPos = editor.document.lineAt(lastLine).range.end;
            await editor.edit((editBuilder) => {
              editBuilder.insert(endPos, msg.text!);
            });
            editor.revealRange(new vscode.Range(endPos, endPos));
          }
        } catch {
          // Ignore malformed messages
        }
      });
    });

    vscode.window.showInformationMessage(
      "CodeBona AI Bridge listening on ws://127.0.0.1:4545"
    );
  };

  startServer();

  const cmd = vscode.commands.registerCommand(
    "codebona.startBridge",
    startServer
  );
  context.subscriptions.push(cmd);
}

export function deactivate() {
  if (wss) {
    wss.close();
    wss = null;
  }
}
