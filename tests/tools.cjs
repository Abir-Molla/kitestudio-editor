/* what the screen tests share, so they run on a Mac, Linux and Windows */
const fs = require("fs"),
  os = require("os"),
  path = require("path"),
  crypto = require("crypto"),
  { spawn } = require("child_process");
const APP = path.join(__dirname, "..");
exports.temp = (name) => fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), name))).replaceAll("\\", "/");
exports.copy = (a, b) => fs.cpSync(a, b, { recursive: true });
exports.sha = (f) => crypto.createHash("sha1").update(fs.readFileSync(f)).digest("hex");
/* the app, with a home folder, project folders or a renderer of the test's own */
exports.serve = (port, { bin, home, folders, ...env }, err = "ignore") => {
  env = { ...process.env, PYTHONUTF8: "1", ...env };
  delete env.KITESTUDIO_FOLDERS;
  if (folders) env.KITESTUDIO_FOLDERS = folders.join(path.delimiter);
  if (home) env.HOME = env.USERPROFILE = home;
  const P = Object.keys(env).find((k) => k.toUpperCase() === "PATH");
  if (bin) env[P] = bin + path.delimiter + env[P];
  return spawn(process.env.PYTHON || "python3", [APP + "/server.py", port], { env, stdio: ["ignore", "ignore", err] });
};
/* a stand-in for the renderer: "npx" that runs these lines of JavaScript. O is the file to write, and make(...) is FFmpeg */
exports.npx = (bin, js) => {
  fs.writeFileSync(
    bin + "/npx.cjs",
    `const fs = require("fs"), A = process.argv.slice(2), O = A[A.indexOf("-o") + 1],
  make = (...a) => require("child_process").execFileSync("ffmpeg", ["-v", "error", "-y", ...a, "-pix_fmt", "yuv420p", O], { stdio: "inherit" });\n${js}\n`,
  );
  fs.writeFileSync(bin + "/npx", `#!/bin/sh\nexec node "${bin}/npx.cjs" "$@"\n`, { mode: 0o755 });
  fs.writeFileSync(bin + "/npx.cmd", `@node "%~dp0npx.cjs" %*\r\n`);
};
