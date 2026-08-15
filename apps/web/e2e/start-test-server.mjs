import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const port = process.env.PLAYWRIGHT_PORT ?? "3101";
const parentPid = process.ppid;
const nextBin = resolve("node_modules/next/dist/bin/next");
const server = spawn(process.execPath, [nextBin, "start", "-p", port], {
  stdio: "inherit",
  windowsHide: true,
});
const pidFile = process.env.PLAYWRIGHT_SERVER_PID_FILE;
if (pidFile && server.pid) {
  mkdirSync(dirname(pidFile), { recursive: true });
  writeFileSync(pidFile, String(server.pid), { encoding: "utf8", flag: "wx" });
}

let shuttingDown = false;

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  if (server.exitCode === null) server.kill();

  const forceStop = setTimeout(() => {
    if (server.exitCode === null) server.kill("SIGKILL");
  }, 2_000);
  forceStop.unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

const parentWatch = setInterval(() => {
  try {
    process.kill(parentPid, 0);
  } catch {
    shutdown();
  }
}, 250);

server.on("exit", (code) => {
  clearInterval(parentWatch);
  if (pidFile) rmSync(pidFile, { force: true });
  process.exitCode = shuttingDown ? 0 : (code ?? 1);
});
