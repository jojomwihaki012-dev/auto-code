export class VSCodeBridgeClient {
  private ws: WebSocket | null = null;
  private onStatusChange: (connected: boolean) => void;

  constructor(onStatusChange: (connected: boolean) => void) {
    this.onStatusChange = onStatusChange;
  }

  connect(url = "ws://127.0.0.1:4545") {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    try {
      const ws = new WebSocket(url);
      ws.onopen = () => {
        this.ws = ws;
        this.onStatusChange(true);
      };
      ws.onclose = () => {
        this.ws = null;
        this.onStatusChange(false);
      };
      ws.onerror = () => {
        this.ws = null;
        this.onStatusChange(false);
      };
    } catch {
      this.onStatusChange(false);
    }
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
      this.onStatusChange(false);
    }
  }

  sendOpen(filePath: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "open", filePath }));
    }
  }

  sendType(text: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "type", text }));
    }
  }

  sendPause() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "pause" }));
    }
  }

  sendResume() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "resume" }));
    }
  }

  sendStop() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "stop" }));
    }
  }

  sendSetSpeed(wpm: number) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "setSpeed", wpm }));
    }
  }
}
