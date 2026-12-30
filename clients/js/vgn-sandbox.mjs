// VGNCloud Sandbox for Node.js 20 and newer, Deno and Bun. One file, nothing to install.
// The key is read from VGN_SANDBOX_KEY. Do not use it in a browser: everybody could read the key.

export const version = "1.0.0";

const env = (name) => globalThis.process?.env?.[name];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** An answer that was not a success. `code` stays the same between versions, the text may change. */
export class SandboxError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "SandboxError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Reads a webhook message and makes sure that it came from us. `body` is the
 * request exactly as it arrived, `signature` is its X-VGN-Signature header.
 * Throws when the message is not ours or is older than `tolerance` seconds.
 */
export async function verifyWebhook(body, signature, secret, tolerance = 300) {
  const bytes = (v) => (typeof v === "string" ? new TextEncoder().encode(v) : v);
  const [, at, hex] = /^t=(\d{1,15}),v1=([0-9a-f]{64})$/.exec(signature ?? "") ?? [];
  const raw = bytes(body);
  const head = bytes(`${at}.`);
  const signed = new Uint8Array(head.length + raw.length);
  signed.set(head);
  signed.set(raw, head.length);
  const key = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const given = Uint8Array.from((hex ?? "").match(/../g) ?? [], (x) => parseInt(x, 16));
  if (!(await crypto.subtle.verify("HMAC", key, given, signed))) throw new Error("the webhook signature is wrong");
  if (Math.abs(Date.now() / 1000 - Number(at)) > tolerance) throw new Error("the webhook message is too old");
  return JSON.parse(new TextDecoder().decode(raw));
}

export class Client {
  #key;

  constructor({ apiKey = env("VGN_SANDBOX_KEY"), url = env("VGN_SANDBOX_URL") ?? "https://vgncloud.com/sandbox" } = {}) {
    if (!apiKey) throw new Error("Set VGN_SANDBOX_KEY or give apiKey.");
    this.#key = apiKey;
    this.url = url.replace(/\/+$/, "");
  }

  /** Sends one request. Only calls that are safe to repeat get more than one try. */
  async fetch(method, path, { body, query, headers, tries = method === "GET" ? 3 : 1, signal } = {}) {
    const url = new URL(`${this.url}/v1/${path}`);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    const raw = typeof body === "string" || body instanceof Uint8Array;
    for (let n = 1; ; n++) {
      let res;
      try {
        res = await fetch(url, {
          method,
          signal,
          redirect: "manual", // The key must never follow a redirect to another address.
          headers: { Authorization: `Bearer ${this.#key}`, ...(body === undefined ? {} : { "Content-Type": raw ? "application/octet-stream" : "application/json" }), ...headers },
          body: body === undefined || raw ? body : JSON.stringify(body),
        });
      } catch (err) {
        if (signal?.aborted) throw err;
        if (n < tries) {
          await wait(1000 * n);
          continue;
        }
        throw new SandboxError(0, "offline", `No connection to ${this.url}: ${err.message}`);
      }
      if (res.ok) return res;
      const text = await res.text();
      if (n < tries && [429, 502, 503, 504].includes(res.status)) {
        const told = Number(res.headers.get("Retry-After"));
        await wait(1000 * (told > 0 ? Math.min(told, 60) : n));
        continue;
      }
      let problem;
      try {
        problem = JSON.parse(text).error;
      } catch {
        // Not from us, such as a proxy's own page.
      }
      throw new SandboxError(res.status, problem?.code ?? "unknown", problem?.message ?? `The server answered ${res.status}.`);
    }
  }

  /** The templates that your team has saved. */
  async templates() {
    return (await this.call("GET", "templates")).templates;
  }

  async deleteTemplate(name) {
    await this.call("DELETE", `templates/${encodeURIComponent(name)}`);
  }

  /** Any other call, such as `client.call("GET", "usage", { query: { by: "tier" } })`. */
  async call(method, path, options) {
    const res = await this.fetch(method, path, { tries: method === "GET" ? 3 : 1, ...options });
    const text = await res.text();
    return text ? JSON.parse(text) : undefined;
  }
}

/** One machine. Stop it when you are done, or write `await using box = await Sandbox.create()`. */
export class Sandbox {
  constructor(client, info) {
    this.client = client;
    this.info = info;
  }

  static async create(spec = {}, client = new Client()) {
    // With the same Idempotency-Key a second try never starts a second machine.
    return new Sandbox(client, await client.call("POST", "sandboxes", { body: spec, headers: { "Idempotency-Key": crypto.randomUUID() }, tries: 3 }));
  }

  static async get(id, client = new Client()) {
    return new Sandbox(client, await client.call("GET", `sandboxes/${encodeURIComponent(id)}`));
  }

  static async *list({ state = "live", label } = {}, client = new Client()) {
    let cursor;
    do {
      const page = await client.call("GET", "sandboxes", { query: { state, label, cursor } });
      for (const info of page.sandboxes) yield new Sandbox(client, info);
      cursor = page.next_cursor;
    } while (cursor);
  }

  get id() {
    return this.info.id;
  }

  get state() {
    return this.info.state;
  }

  #path(rest = "") {
    return `sandboxes/${this.id}${rest}`;
  }

  async #change(method, rest, body) {
    this.info = await this.client.call(method, this.#path(rest), { body, tries: method === "POST" ? 1 : 3 });
    return this;
  }

  refresh() {
    return this.#change("GET", "");
  }

  /** Runs a shell command and waits for it. `onOutput(stream, text)` gets the output as it comes. */
  async run(cmd, { workdir, env: vars, stdin, timeoutMs = 600_000, onOutput, signal } = {}) {
    const res = await this.client.fetch("POST", this.#path("/exec"), { body: { cmd, workdir, env: vars, stdin, timeout_ms: timeoutMs, stream: true }, signal });
    const out = { stdout: "", stderr: "" };
    const text = new TextDecoder();
    let rest = "";
    for await (const chunk of res.body) {
      const lines = (rest + text.decode(chunk, { stream: true })).split("\n");
      rest = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const m = JSON.parse(line);
        if (m.type === "exit") return { ...out, exitCode: m.exit_code, timedOut: !!m.timed_out, truncated: !!m.truncated };
        if (m.type === "error") throw new SandboxError(502, m.error.code, m.error.message);
        out[m.type] += m.data ?? "";
        onOutput?.(m.type, m.data ?? "");
      }
    }
    throw new SandboxError(502, "unreachable", "The answer ended too early.");
  }

  /** Starts a program that keeps running, such as a web server. Its output goes to `logPath`. */
  async start(cmd, { workdir, env: vars } = {}) {
    const r = await this.client.call("POST", this.#path("/exec"), { body: { cmd, workdir, env: vars, background: true } });
    return { pid: r.pid, logPath: r.log_path };
  }

  async readFile(path) {
    return new Uint8Array(await (await this.client.fetch("GET", this.#path("/files"), { query: { path }, tries: 3 })).arrayBuffer());
  }

  async writeFile(path, data, { mode } = {}) {
    await this.client.call("PUT", this.#path("/files"), { query: { path, mode }, body: data, tries: 3 });
  }

  async deleteFile(path) {
    await this.client.call("DELETE", this.#path("/files"), { query: { path } });
  }

  async listFiles(path = "/workspace") {
    return (await this.client.call("GET", this.#path("/list"), { query: { path } })).entries ?? [];
  }

  /** The address of a port in the sandbox. A private one has a token in it, so treat the link as a secret. */
  async previewUrl(port) {
    return (await this.client.call("GET", this.#path("/preview"), { query: { port } })).url;
  }

  pause() {
    return this.#change("POST", "/pause", {});
  }

  resume(ttlSeconds) {
    return this.#change("POST", "/resume", ttlSeconds ? { ttl_seconds: ttlSeconds } : {});
  }

  /** Sets the end time to this many seconds from now. */
  extend(ttlSeconds) {
    return this.#change("POST", "/extend", { ttl_seconds: ttlSeconds });
  }

  /** Keeps the files of this sandbox. Start new ones with `Sandbox.create({ template: name })`. */
  saveTemplate(name, { about } = {}) {
    return this.client.call("POST", this.#path("/template"), { body: { name, about } });
  }

  /** Deletes the machine and everything in it. */
  stop() {
    return this.#change("DELETE", "");
  }

  async [Symbol.asyncDispose ?? Symbol.for("Symbol.asyncDispose")]() {
    await this.stop();
  }
}
