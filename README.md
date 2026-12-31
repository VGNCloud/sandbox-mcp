# VGNCloud Sandbox MCP

Give each AI coding agent an isolated Linux VM in Helsinki, Finland.

## Connect

[Create an API key](https://vgncloud.com/sandbox/app/keys) and put it in the environment as `VGN_SANDBOX_KEY`. The key is shown only once. Never commit it.

```sh
export VGN_SANDBOX_KEY=vgn_...
```

### Claude Code

```sh
claude mcp add --transport http vgn-sandbox https://vgncloud.com/sandbox/mcp \
  --header "Authorization: Bearer $VGN_SANDBOX_KEY"
```

### Codex

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.vgn-sandbox]
url = "https://vgncloud.com/sandbox/mcp"
bearer_token_env_var = "VGN_SANDBOX_KEY"
```

### Cursor

Add to `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "vgn-sandbox": {
      "url": "https://vgncloud.com/sandbox/mcp",
      "headers": {
        "Authorization": "Bearer ${env:VGN_SANDBOX_KEY}"
      }
    }
  }
}
```

If the server answers that the key is wrong, your Cursor version may not have filled in the variable. Then write the key in this file instead, and keep the file out of version control.

### server.json

The transport is Streamable HTTP. [server.json](server.json) is the entry in the Official MCP Registry:

```json
"remotes": [
  {
    "type": "streamable-http",
    "url": "https://vgncloud.com/sandbox/mcp",
    "headers": [{ "name": "Authorization", "isRequired": true, "isSecret": true }]
  }
]
```

## Claude Code plugin

This repository is a Claude Code plugin. Once it is approved, you can install it from the Claude Directory or with `/plugin`. To load this checkout locally:

```sh
claude --plugin-dir .
```

## What you can do

- Start a VM for a task and delete it when the work is done.
- Run commands, also programs that keep running in the background.
- Write, read and list files.
- Pause a VM and resume it within 7 days with the same memory and files.
- Open a web app running in the VM through a private preview link.
- Choose what the VM can reach: the whole internet, only the hosts you list, or nothing.

| Tool | What it does |
| --- | --- |
| `create_sandbox` | Starts a sandbox |
| `run_command` | Runs a command, for at most 5 minutes or in the background |
| `write_file` | Writes a text file |
| `read_file` | Reads a text file, at most 1 MB |
| `list_files` | Lists a folder |
| `list_sandboxes` | Lists the sandboxes that have not ended |
| `pause_sandbox` | Pauses the VM and keeps files |
| `resume_sandbox` | Resumes work and billing |
| `save_template` | Saves the disk as a template |
| `list_templates` | Lists team templates |
| `stop_sandbox` | Deletes a sandbox |
| `get_preview_url` | Gives the address of a port |

## Why VGNCloud Sandbox

- Every VM has its own Linux kernel, inside a Firecracker virtual machine.
- API keys that you save as secrets stay outside the VM. They are added to requests on the way out.
- Your data is on our own servers in Helsinki.
- A Finnish company: the GDPR applies to your data and you pay in euros.
- Support answers in Finnish and English.

## Python, JavaScript and curl

Install the client for your language. Python must be 3.9 or newer, and Node.js 20 or newer. Each client is one file and needs nothing else.

```sh
pip install vgn-sandbox
npm install vgn-sandbox
```

The examples start a VM, run a program in it and delete it. From a clone of this repository they run without installing anything.

```sh
PYTHONPATH=clients/python python3 examples/start.py
node examples/start.mjs
sh examples/start.sh
```

A running VM costs money until it is stopped or its time runs out.

## Pricing

From €0.03/h, billed by the second. See [current prices](https://vgncloud.com/sandbox/#pricing).

## Links

- [vgncloud.com/sandbox](https://vgncloud.com/sandbox)
- [Documentation](https://vgncloud.com/sandbox/docs/)
- [Privacy](https://vgncloud.com/privacy/)
- Official MCP Registry: `com.vgncloud/sandbox`

## License

[MIT](LICENSE)
