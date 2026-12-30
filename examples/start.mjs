import { Sandbox } from "../clients/js/vgn-sandbox.mjs";

const box = await Sandbox.create({ template: "node", ttl_seconds: 600 });
try {
  await box.writeFile("/workspace/hello.js", "console.log(6 * 7)");
  const result = await box.run("node hello.js");
  console.log(result.stdout);
} finally {
  await box.stop();
}
