"""
TrafficFlow local helper — listens on 127.0.0.1 so the web app can start AI + worker with one click.
Browsers cannot run start.bat directly; this small agent can.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

ROOT = Path(os.environ.get("TRAFFICFLOW_ROOT", Path(__file__).resolve().parent.parent))
PID_FILE = Path(__file__).resolve().parent / ".pids.json"
WEB_ENV = ROOT / "web" / ".env"
PORT = int(os.environ.get("LOCAL_AGENT_PORT", "3939"))

load_dotenv(WEB_ENV)

app = FastAPI(title="TrafficFlow Local Agent", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _ai_python() -> Path:
    win = ROOT / "ai-service" / ".venv" / "Scripts" / "python.exe"
    if win.exists():
        return win
    unix = ROOT / "ai-service" / ".venv" / "bin" / "python"
    if unix.exists():
        return unix
    raise FileNotFoundError("AI environment not found — run setup.bat first")


def _pid_alive(pid: int | None) -> bool:
    if not pid:
        return False
    try:
        if sys.platform == "win32":
            import ctypes

            PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
            handle = ctypes.windll.kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
            if handle:
                ctypes.windll.kernel32.CloseHandle(handle)
                return True
            return False
        os.kill(pid, 0)
        return True
    except (OSError, AttributeError):
        return False


def _read_pids() -> dict[str, int]:
    if not PID_FILE.exists():
        return {}
    try:
        return json.loads(PID_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {}


def _write_pids(ai_pid: int | None, worker_pid: int | None) -> None:
    PID_FILE.write_text(
        json.dumps({"ai": ai_pid, "worker": worker_pid}, indent=2),
        encoding="utf-8",
    )


def _ai_healthy() -> bool:
    try:
        r = httpx.get("http://127.0.0.1:8000/health", timeout=2.0)
        return r.status_code == 200
    except httpx.HTTPError:
        return False


def _spawn_ai() -> subprocess.Popen:
    python = _ai_python()
    env = os.environ.copy()
    env["YOLO_DEVICE"] = env.get("YOLO_DEVICE", "auto")
    kwargs: dict = {
        "cwd": str(ROOT / "ai-service"),
        "env": env,
    }
    if sys.platform == "win32":
        kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
    return subprocess.Popen(
        [str(python), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
        **kwargs,
    )


def _spawn_worker() -> subprocess.Popen:
    npx = "npx.cmd" if sys.platform == "win32" else "npx"
    kwargs: dict = {
        "cwd": str(ROOT / "web"),
        "env": os.environ.copy(),
    }
    if sys.platform == "win32":
        kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
    return subprocess.Popen(
        [npx, "tsx", "src/worker/index.ts"],
        **kwargs,
    )


def _ensure_worker_running(pids: dict[str, int]) -> int | None:
    worker_pid = pids.get("worker")
    if _pid_alive(worker_pid):
        return worker_pid
    proc = _spawn_worker()
    return proc.pid


@app.get("/health")
def health():
    return {"ok": True, "root": str(ROOT)}


@app.get("/status")
def status():
    pids = _read_pids()
    ai_running = _ai_healthy()
    worker_running = _pid_alive(pids.get("worker"))
    inference = None
    if ai_running:
        try:
            inference = httpx.get("http://127.0.0.1:8000/health", timeout=3.0).json().get("inference")
        except httpx.HTTPError:
            pass
    return {
        "agent": True,
        "aiRunning": ai_running,
        "workerRunning": worker_running,
        "ready": ai_running and worker_running,
        "inference": inference,
    }


@app.post("/start")
def start_engine():
    if not WEB_ENV.exists():
        raise HTTPException(
            status_code=503,
            detail="TrafficFlow is not set up on this PC. Run setup.bat once, then try again.",
        )

    try:
        _ai_python()
    except FileNotFoundError as err:
        raise HTTPException(status_code=503, detail=str(err)) from err

    pids = _read_pids()
    started: list[str] = []

    if _ai_healthy():
        started.append("ai_already_running")
    else:
        if _pid_alive(pids.get("ai")):
            for _ in range(15):
                if _ai_healthy():
                    break
                time.sleep(1)
        if not _ai_healthy():
            ai_proc = _spawn_ai()
            pids["ai"] = ai_proc.pid
            started.append("ai")
            for _ in range(45):
                if _ai_healthy():
                    break
                time.sleep(1)
            if not _ai_healthy():
                raise HTTPException(
                    status_code=503,
                    detail="AI engine did not start. Run setup.bat or check ai-service/.venv",
                )

    worker_pid = _ensure_worker_running(pids)
    if worker_pid:
        pids["worker"] = worker_pid
        if "ai_already_running" not in started:
            started.append("worker")
        elif not _pid_alive(_read_pids().get("worker")):
            started.append("worker")

    _write_pids(pids.get("ai"), pids.get("worker"))

    return {
        "started": True,
        "components": started,
        "status": status(),
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="info")
