import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const win = process.platform === "win32";
const venv = join(process.cwd(), ".venv", win ? "Scripts" : "bin", win ? "python.exe" : "python");

const candidates = [
  ...(existsSync(venv) ? [[venv]] : []),
  ...(win ? [["py", "-3"], ["python"], ["python3"]] : [["python3"], ["python"]]),
];

const works = (cmd) => {
  const r = spawnSync(cmd[0], [...cmd.slice(1), "-c", "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)"], { stdio: "ignore" });
  return r.status === 0;
};

const python = candidates.find(works);
if (!python) {
  console.error("Python 3 wasn't found. Install it from https://www.python.org/downloads/ (tick \"Add python.exe to PATH\"), then try again.");
  process.exit(1);
}

const r = spawnSync(python[0], [...python.slice(1), ...process.argv.slice(2)], { stdio: "inherit" });
process.exit(r.status ?? 1);
