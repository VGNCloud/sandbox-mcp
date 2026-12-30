"""VGNCloud Sandbox for Python 3.9 and newer. One file, nothing to install.

    from vgn_sandbox import Sandbox

    with Sandbox.create(template="python") as box:
        print(box.run("python3 --version").stdout)

The key is read from VGN_SANDBOX_KEY. All of it is explained at https://vgncloud.com/sandbox/docs/
"""

from __future__ import annotations

import hashlib
import hmac
import http.client
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from dataclasses import dataclass
from typing import Any, Callable, Dict, Iterator, List, Optional, Union

__version__ = "1.0.0"
__all__ = ["Client", "Sandbox", "Result", "SandboxError", "verify_webhook"]


class SandboxError(Exception):
    """An answer that was not a success. `code` stays the same between versions, the text may change."""

    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code


@dataclass
class Result:
    stdout: str
    stderr: str
    exit_code: int
    timed_out: bool = False
    truncated: bool = False
    pid: Optional[int] = None
    log_path: Optional[str] = None


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args: Any, **kwargs: Any) -> None:
        return None  # The key must never follow a redirect to another address.


def verify_webhook(body: Union[str, bytes], signature: str, secret: str, tolerance: int = 300) -> Dict[str, Any]:
    """Reads a webhook message and makes sure that it came from us.

    body is the request exactly as it arrived, signature is its X-VGN-Signature header.
    Raises ValueError when the message is not ours or is older than tolerance seconds.
    """
    raw = body.encode() if isinstance(body, str) else bytes(body)
    parts = dict(p.split("=", 1) for p in (signature or "").split(",") if "=" in p)
    at = parts.get("t", "")
    good = hmac.new(secret.encode(), at.encode() + b"." + raw, hashlib.sha256).hexdigest()
    if not at.isdigit() or not hmac.compare_digest(good.encode(), parts.get("v1", "").encode()):
        raise ValueError("the webhook signature is wrong")
    if abs(time.time() - int(at)) > tolerance:
        raise ValueError("the webhook message is too old")
    return json.loads(raw)


class Client:
    def __init__(self, api_key: Optional[str] = None, url: Optional[str] = None, timeout: float = 90):
        self._key = api_key or os.environ.get("VGN_SANDBOX_KEY", "")
        if not self._key:
            raise ValueError("Set VGN_SANDBOX_KEY or give api_key.")
        self.url = (url or os.environ.get("VGN_SANDBOX_URL") or "https://vgncloud.com/sandbox").rstrip("/")
        self.timeout = timeout
        self._opener = urllib.request.build_opener(_NoRedirect)

    def open(self, method: str, path: str, body: Union[None, dict, bytes] = None, query: Optional[Dict[str, Any]] = None, headers: Optional[Dict[str, str]] = None, tries: int = 1, timeout: Optional[float] = None):
        """Sends one request and returns the open answer. Only calls that are safe to repeat get more than one try."""
        url = f"{self.url}/v1/{path}"
        if query:
            url += "?" + urllib.parse.urlencode({k: v for k, v in query.items() if v is not None})
        data = body if body is None or isinstance(body, bytes) else json.dumps(body).encode()
        head = {"Authorization": f"Bearer {self._key}", "User-Agent": f"vgn-sandbox-python/{__version__}", **(headers or {})}
        if data is not None:
            head.setdefault("Content-Type", "application/octet-stream" if isinstance(body, bytes) else "application/json")
        for left in range(tries - 1, -1, -1):
            request = urllib.request.Request(url, data=data, method=method, headers=head)
            try:
                return self._opener.open(request, timeout=timeout or self.timeout)
            except urllib.error.HTTPError as err:
                with err:
                    text = err.read()
                if left and err.code in (429, 502, 503, 504):
                    wait = err.headers.get("Retry-After") or ""
                    time.sleep(min(int(wait), 60) if wait.isdigit() else tries - left)
                    continue
                try:
                    problem = json.loads(text)["error"]
                    raise SandboxError(err.code, problem["code"], problem["message"]) from None
                except (ValueError, KeyError, TypeError):
                    raise SandboxError(err.code, "unknown", f"The server answered {err.code}.") from None
            except (OSError, http.client.HTTPException) as err:
                if left:
                    time.sleep(1.0 * (tries - left))
                    continue
                raise SandboxError(0, "offline", f"No connection to {self.url}: {getattr(err, 'reason', err)}") from err
        raise AssertionError("unreachable")

    def templates(self) -> List[Dict[str, Any]]:
        """The templates that your team has saved."""
        return self.call("GET", "templates")["templates"]

    def delete_template(self, name: str) -> None:
        self.call("DELETE", "templates/" + urllib.parse.quote(name, safe=""))

    def call(self, method: str, path: str, body: Optional[dict] = None, **options: Any) -> Any:
        if method == "GET":
            options.setdefault("tries", 3)
        with self.open(method, path, body, **options) as answer:
            text = answer.read()
        return json.loads(text) if text else None


class Sandbox:
    """One machine. As a context manager it is stopped at the end, and charging ends."""

    def __init__(self, client: Client, info: Dict[str, Any]):
        self.client = client
        self.info = info

    @classmethod
    def create(cls, client: Optional[Client] = None, **spec: Any) -> "Sandbox":
        """Fields: name, template, tier, ttl_seconds, on_timeout, network, allowed_hosts, env, secrets, labels, preview."""
        client = client or Client()
        # With the same Idempotency-Key a second try never starts a second machine.
        return cls(client, client.call("POST", "sandboxes", spec, headers={"Idempotency-Key": str(uuid.uuid4())}, tries=3))

    @classmethod
    def get(cls, sandbox_id: str, client: Optional[Client] = None) -> "Sandbox":
        client = client or Client()
        return cls(client, client.call("GET", f"sandboxes/{urllib.parse.quote(sandbox_id, safe='')}"))

    @classmethod
    def list(cls, client: Optional[Client] = None, state: str = "live", label: Optional[str] = None) -> Iterator["Sandbox"]:
        client = client or Client()
        cursor = None
        while True:
            page = client.call("GET", "sandboxes", query={"state": state, "label": label, "cursor": cursor})
            for info in page["sandboxes"]:
                yield cls(client, info)
            cursor = page.get("next_cursor")
            if not cursor:
                return

    @property
    def id(self) -> str:
        return self.info["id"]

    @property
    def state(self) -> str:
        return self.info["state"]

    def __repr__(self) -> str:
        return f"<Sandbox {self.id} {self.state}>"

    def __enter__(self) -> "Sandbox":
        return self

    def __exit__(self, *_: Any) -> None:
        try:
            self.stop()
        except SandboxError as err:
            if err.status not in (404, 409):
                raise

    def _path(self, rest: str = "") -> str:
        return f"sandboxes/{self.id}{rest}"

    def refresh(self) -> "Sandbox":
        self.info = self.client.call("GET", self._path())
        return self

    def run(self, cmd: str, *, workdir: Optional[str] = None, env: Optional[Dict[str, str]] = None, stdin: Optional[str] = None, timeout: float = 600, on_output: Optional[Callable[[str, str], None]] = None, check: bool = False) -> Result:
        """Runs a shell command and waits for it. `on_output(stream, text)` gets the output as it comes."""
        body = {"cmd": cmd, "stream": True, "timeout_ms": int(timeout * 1000)}
        body.update({k: v for k, v in {"workdir": workdir, "env": env, "stdin": stdin}.items() if v is not None})
        out: Dict[str, List[str]] = {"stdout": [], "stderr": []}
        with self.client.open("POST", self._path("/exec"), body, timeout=timeout + 30) as answer:
            for line in answer:
                if not line.strip():
                    continue
                message = json.loads(line)
                kind = message["type"]
                if kind in out:
                    out[kind].append(message.get("data", ""))
                    if on_output:
                        on_output(kind, message.get("data", ""))
                elif kind == "error":
                    raise SandboxError(502, message["error"]["code"], message["error"]["message"])
                elif kind == "exit":
                    result = Result("".join(out["stdout"]), "".join(out["stderr"]), message["exit_code"], message.get("timed_out", False), message.get("truncated", False))
                    if check and (result.exit_code or result.timed_out):
                        raise SandboxError(0, "command_failed", f"The command ended with exit code {result.exit_code}: {result.stderr[-500:]}")
                    return result
        raise SandboxError(502, "unreachable", "The answer ended too early.")

    def start(self, cmd: str, *, workdir: Optional[str] = None, env: Optional[Dict[str, str]] = None) -> Result:
        """Starts a program that keeps running, such as a web server. Its output goes to `log_path`."""
        body: Dict[str, Any] = {"cmd": cmd, "background": True}
        body.update({k: v for k, v in {"workdir": workdir, "env": env}.items() if v is not None})
        answer = self.client.call("POST", self._path("/exec"), body)
        return Result("", "", 0, pid=answer.get("pid"), log_path=answer.get("log_path"))

    def read_file(self, path: str) -> bytes:
        with self.client.open("GET", self._path("/files"), query={"path": path}, tries=3) as answer:
            return answer.read()

    def write_file(self, path: str, data: Union[str, bytes], mode: Optional[str] = None) -> None:
        body = data.encode() if isinstance(data, str) else bytes(data)
        with self.client.open("PUT", self._path("/files"), body, query={"path": path, "mode": mode}, tries=3) as answer:
            answer.read()

    def delete_file(self, path: str) -> None:
        self.client.call("DELETE", self._path("/files"), query={"path": path})

    def list_files(self, path: str = "/workspace") -> List[Dict[str, Any]]:
        return self.client.call("GET", self._path("/list"), query={"path": path})["entries"] or []

    def preview_url(self, port: int) -> str:
        """The address of a port in the sandbox. A private one has a token in it, so treat the link as a secret."""
        return self.client.call("GET", self._path("/preview"), query={"port": port})["url"]

    def pause(self) -> "Sandbox":
        self.info = self.client.call("POST", self._path("/pause"), {})
        return self

    def resume(self, ttl_seconds: Optional[int] = None) -> "Sandbox":
        self.info = self.client.call("POST", self._path("/resume"), {"ttl_seconds": ttl_seconds} if ttl_seconds else {})
        return self

    def extend(self, ttl_seconds: int) -> "Sandbox":
        """Sets the end time to this many seconds from now."""
        self.info = self.client.call("POST", self._path("/extend"), {"ttl_seconds": ttl_seconds})
        return self

    def save_template(self, name: str, about: str = "") -> Dict[str, Any]:
        """Keeps the files of this sandbox. Start new ones with `Sandbox.create(template=name)`."""
        return self.client.call("POST", self._path("/template"), {"name": name, "about": about}, timeout=120)

    def stop(self) -> "Sandbox":
        """Deletes the machine and everything in it."""
        self.info = self.client.call("DELETE", self._path(), tries=3)
        return self
