# CodeBona AI — VS Code WebSocket Bridge

Streams live character-by-character typing from CodeBona AI directly into your active VS Code editor.

## Setup

1. Open a terminal in `vscode-extension/`:
   ```bash
   npm install
   npm run compile
   ```
2. Open `vscode-extension/` in VS Code and press **F5** to launch the Extension Development Host.
3. In the Extension Development Host window, open your target project folder. The bridge automatically listens on `ws://127.0.0.1:4545`.
4. In **CodeBona AI**, click **VS Code Bridge** in the top bar to connect.
