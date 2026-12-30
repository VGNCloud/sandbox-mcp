export declare const version: string;

export declare class SandboxError extends Error {
  readonly status: number;
  readonly code: string;
}

export interface Template {
  name: string;
  about: string;
  base: string;
  state: "saving" | "ready";
  size_mb: number;
  created_at: string;
}

export declare class Client {
  constructor(options?: { apiKey?: string; url?: string });
  readonly url: string;
  /** The templates that your team has saved. */
  templates(): Promise<Template[]>;
  deleteTemplate(name: string): Promise<void>;
  /** Any other call, such as `client.call("GET", "usage", { query: { by: "tier" } })`. */
  call<T = any>(method: string, path: string, options?: { query?: Record<string, string | number | undefined>; body?: unknown; headers?: Record<string, string>; tries?: number; signal?: AbortSignal }): Promise<T>;
}

export interface Spec {
  name?: string;
  /** One of ours, or the name of a template that the team saved. */
  template?: "base" | "python" | "node" | "go" | (string & {});
  tier?: "small" | "standard" | "large" | "xlarge";
  ttl_seconds?: number;
  on_timeout?: "delete" | "pause" | "renew";
  network?: "open" | "allowlist" | "none";
  allowed_hosts?: string[];
  env?: Record<string, string>;
  secrets?: string[];
  labels?: Record<string, string>;
  preview?: "private" | "public";
}

export interface Info extends Required<Omit<Spec, "env" | "ttl_seconds">> {
  id: string;
  state: "creating" | "running" | "pausing" | "paused" | "resuming" | "ended";
  end_reason?: "stopped" | "expired" | "failed" | "lost" | "suspended";
  vcpu: number;
  ram_mb: number;
  created_at: string;
  started_at?: string;
  expires_at?: string;
  paused_at?: string;
  deleted_after?: string;
  ended_at?: string;
  cost_eur: string;
}

export interface Result {
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
  truncated: boolean;
}

export interface FileInfo {
  name: string;
  path: string;
  dir: boolean;
  size: number;
  mode: string;
  modified_at: number;
}

export declare class Sandbox {
  readonly client: Client;
  info: Info;
  static create(spec?: Spec, client?: Client): Promise<Sandbox>;
  static get(id: string, client?: Client): Promise<Sandbox>;
  static list(filter?: { state?: "live" | "all" | Info["state"]; label?: string }, client?: Client): AsyncGenerator<Sandbox>;
  get id(): string;
  get state(): Info["state"];
  refresh(): Promise<this>;
  run(cmd: string, options?: { workdir?: string; env?: Record<string, string>; stdin?: string; timeoutMs?: number; onOutput?: (stream: "stdout" | "stderr", text: string) => void; signal?: AbortSignal }): Promise<Result>;
  start(cmd: string, options?: { workdir?: string; env?: Record<string, string> }): Promise<{ pid: number; logPath: string }>;
  readFile(path: string): Promise<Uint8Array>;
  writeFile(path: string, data: string | Uint8Array, options?: { mode?: string }): Promise<void>;
  deleteFile(path: string): Promise<void>;
  listFiles(path?: string): Promise<FileInfo[]>;
  previewUrl(port: number): Promise<string>;
  saveTemplate(name: string, options?: { about?: string }): Promise<Template>;
  pause(): Promise<this>;
  resume(ttlSeconds?: number): Promise<this>;
  extend(ttlSeconds: number): Promise<this>;
  stop(): Promise<this>;
  /** For `await using`. */
  [Symbol.asyncDispose](): Promise<void>;
}

export interface WebhookMessage {
  id: string;
  type: string;
  team_id: string;
  created_at: string;
  data: Record<string, unknown>;
}

/** Reads a webhook message and makes sure that it came from us. Rejects when it did not. */
export function verifyWebhook(body: string | Uint8Array, signature: string | null | undefined, secret: string, tolerance?: number): Promise<WebhookMessage>;
