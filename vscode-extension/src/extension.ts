import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import { WebSocketServer } from "ws";

let wss: WebSocketServer | null = null;

export function activate(context: vscode.ExtensionContext) {
  const startServer = () => {
    if (wss) {
      vscode.window.showInformationMessage(
        "CodeBona Bridge is already running on ws://127.0.0.1:4545"
      );
      return;
    }

    wss = new WebSocketServer({ host: "127.0.0.1", port: 4545 });

    wss.on("connection", (ws) => {
      vscode.window.setStatusBarMessage(
        "$(plug) CodeBona AI Connected",
        4000
      );

      ws.on("message", async (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type: "open" | "type";
            filePath?: string;
            text?: string;
          };

          const workspaceFolder =
            vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
          if (!workspaceFolder) return;

          if (msg.type === "open" && msg.filePath) {
            const targetPath = path.join(workspaceFolder, msg.filePath);
            fs.mkdirSync(path.dirname(targetPath), { recursive: true });
            fs.writeFileSync(targetPath, "", "utf-8");
            const doc = await vscode.workspace.openTextDocument(targetPath);
            await vscode.window.showTextDocument(doc, { preview: false });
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
