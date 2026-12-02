export type SessionStatus =
  | "idle"
  | "working"
  | "break"
  | "paused"
  | "completed";

export type AgentMode = "demo" | "library" | "live";

export type TypingSpeed = "slow" | "normal" | "fast";

export interface SessionConfig {
  task: string;
  /** Total coding duration in minutes (min 90, max 600, default 120) */
  totalDurationMinutes: number;
  /** Work interval in minutes (default 60) */
  workIntervalMinutes: number;
  /** Rest interval in minutes (default 3; 2, 3, 5 or custom) */
  restIntervalMinutes: number;
}

export interface FileNode {
  id: string;
  name: string;
  path: string;
  type: "file" | "folder";
  language?: string;
  content?: string;
  children?: FileNode[];
  isOpen?: boolean;
}

export interface AgentTask {
  id: string;
  title: string;
  status: "pending" | "in_progress" | "completed";
  filePath?: string;
}

export interface TerminalLine {
  id: string;
  text: string;
  type: "command" | "stdout" | "stderr" | "success" | "info";
  timestamp: string;
}

export interface ActivityEvent {
  id: string;
  message: string;
  detail?: string;
  type: "create" | "edit" | "command" | "test" | "system";
  timestamp: string;
}

/**
 * Contract for connecting a real AI coding agent backend (e.g., WebSocket / SSE / REST)
 * in place of the built-in DemoAgent.
 */
export interface AgentAdapter {
  mode: AgentMode;
  start(task: string): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  readFile(path: string): Promise<string | null>;
  writeFile(path: string, content: string): Promise<void>;
  runCommand(command: string): Promise<{ exitCode: number; output: string }>;
}
