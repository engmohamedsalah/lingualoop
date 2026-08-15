import { readFileSync, rmSync } from "node:fs";

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export default async function globalTeardown() {
  const pidFile = process.env.PLAYWRIGHT_SERVER_PID_FILE;
  if (!pidFile) return;

  let serverPid;
  try {
    serverPid = Number.parseInt(readFileSync(pidFile, "utf8"), 10);
  } catch {
    return;
  }

  try {
    if (!Number.isSafeInteger(serverPid) || serverPid <= 0) return;
    process.kill(serverPid);
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await wait(100);
      try {
        process.kill(serverPid, 0);
      } catch {
        return;
      }
    }
    process.kill(serverPid, "SIGKILL");
  } catch (error) {
    if (error?.code !== "ESRCH") throw error;
  } finally {
    rmSync(pidFile, { force: true });
  }
}
