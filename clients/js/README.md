# vgn-sandbox

JavaScript client for [VGNCloud Sandbox](https://vgncloud.com/sandbox/): isolated Linux VMs for AI coding agents, hosted in Helsinki. For Node.js 20 or newer, Deno and Bun. Do not use it in a browser.

```sh
npm install vgn-sandbox
```

Put your [API key](https://vgncloud.com/sandbox/app/keys) in `VGN_SANDBOX_KEY`.

```js
import { Sandbox } from "vgn-sandbox";

const box = await Sandbox.create({ template: "node", ttl_seconds: 600 });
try {
  await box.writeFile("/workspace/hello.js", "console.log(6 * 7)");
  console.log((await box.run("node hello.js")).stdout);
} finally {
  await box.stop();
}
```

[Documentation](https://vgncloud.com/sandbox/docs/)
