---
name: vgn-sandbox
description: Run untrusted code, tests, and builds in an isolated Linux VM away from the user's machine, and share a preview URL. Use when the user asks to execute code, clone a repo, run tests or a build, or open a web preview in a sandbox.
---

# VGNCloud Sandbox

Use this skill when work should run in an isolated Linux VM instead of on the user's machine.

## When to use the sandbox

- Running untrusted code, including code the user did not write.
- Running tests and builds away from the user's machine.
- Sharing a preview URL for a web app running in the VM.

Each sandbox is a Linux virtual machine with its own kernel, hosted in Helsinki, Finland. The VM can reach the whole internet, only hosts that are listed, or nothing.

## Basic flow

1. Create a VM with `create_sandbox`.
2. Clone the repository into the VM. Use `run_command` for git and other shell commands, and `write_file`, `read_file`, and `list_files` for files.
3. Run commands with `run_command`. A command can run for at most 5 minutes, or in the background for a program that keeps running, such as a web server.
4. Open a preview with `get_preview_url` for the port the app listens on. A private preview link includes a token, so treat the whole link as a secret.
5. Pause with `pause_sandbox` if the same memory and files should be kept, or delete with `stop_sandbox` when the work is done.

A paused VM can be resumed within 7 days with `resume_sandbox`. A running VM costs money until it is stopped or its time runs out, so pause or delete it when finished.

## Tools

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

Create an API key at https://vgncloud.com/sandbox/app/keys. Never write the key into files or command output.
