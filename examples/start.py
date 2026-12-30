from vgn_sandbox import Sandbox

with Sandbox.create(template="python", ttl_seconds=600) as box:
    box.write_file("/workspace/hello.py", "print(6 * 7)")
    result = box.run("python3 hello.py")
    print(result.stdout)
