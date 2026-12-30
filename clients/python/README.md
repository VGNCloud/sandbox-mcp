# vgn-sandbox

Python client for [VGNCloud Sandbox](https://vgncloud.com/sandbox/): isolated Linux VMs for AI coding agents, hosted in Helsinki.

```sh
pip install vgn-sandbox
```

Put your [API key](https://vgncloud.com/sandbox/app/keys) in `VGN_SANDBOX_KEY`.

```python
from vgn_sandbox import Sandbox

with Sandbox.create(template="python", ttl_seconds=600) as box:
    box.write_file("/workspace/hello.py", "print(6 * 7)")
    print(box.run("python3 hello.py").stdout)
```

[Documentation](https://vgncloud.com/sandbox/docs/)
