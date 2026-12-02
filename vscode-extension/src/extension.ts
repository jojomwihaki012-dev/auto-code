import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import { WebSocketServer, WebSocket } from "ws";

let wss: WebSocketServer | null = null;
let isPaused = false;
let isStopped = false;
let currentWpm = 45; // Normal: 45 WPM (Slow: 25, Fast: 65)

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
            type: "open" | "type" | "writeFile" | "pause" | "resume" | "stop" | "setSpeed";
            filePath?: string;
            text?: string;
            content?: string;
            wpm?: number;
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
            for (let i = 0; i < fullText.length; i++) {
              if (isStopped) break;
              while (isPaused && !isStopped) {
                await sleep(150);
              }
              if (isStopped) break;

              const ch = fullText[i];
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
