# CodeBona AI — VS Code WebSocket Bridge

Streams live character-by-character typing from CodeBona AI directly into your active VS Code editor.

## Human Mode — typing like a person

The bridge shares the web IDE's Human Mode settings (`humanSettings`
messages: on/off, WPM, typo rate), so VS Code types at the same speed
and rhythm as the in-browser editor: variable per-key delays, bursts,
longer pauses at line breaks and punctuation, and a rare typo
(~1–2% of letters) that is always corrected with Backspace — the
final text is always exactly correct. Turn Human Mode off in the
workspace editor and the extension applies text instantly instead.
It also handles single key actions from the web IDE's
keyboard-automation layer: `save` (Ctrl+S), `undo` (Ctrl+Z),
`find` (Ctrl+F) and `enter`.

Human Mode only simulates typing speed/rhythm inside the editor. It
does not claim the agent is a human, and it must not be used to
impersonate a person on any external site.

## Setup

1. Open a terminal in `vscode-extension/`:
   ```bash
   npm install
   npm run compile
   ```
2. Open `vscode-extension/` in VS Code and press **F5** to launch the Extension Development Host.
3. In the Extension Development Host window, open your target project folder. The bridge automatically listens on `ws://127.0.0.1:4545`.
4. In **CodeBona AI**, click **VS Code Bridge** in the top bar to connect.
