"""Shared ephemeral PostgreSQL 18 fixture and JWT test helpers for NaviSuRe API suites."""

from __future__ import annotations

import asyncio
import secrets
import shutil
import subprocess
import tempfile
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

import jwt
import pytest

from app.core.config import Settings
from app.core.database import dispose_all_engines

ROOT = Path(__file__).resolve().parents[3]
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
MIGRATIONS_DIR = ROOT / "database" / "migrations"
SEED_FILE = ROOT / "database" / "seeds" / "001_synthetic_fixtures.sql"
API_TEST_PORT = 55434

AUTH_LOCAL_SHIM_SQL = """
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  raw_app_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
"""


def psql_exec(
    sql: str | None = None, *, file_path: Path | None = None
) -> subprocess.CompletedProcess[str]:
    cmd = [
        str(PG_BIN / "psql.exe"),
        "-X",
        "-w",
        "-q",
        "-t",
        "-A",
        "-h",
        "127.0.0.1",
        "-p",
        str(API_TEST_PORT),
        "-U",
        "pgadmin",
        "-d",
        "navisure_api_test",
        "-v",
        "ON_ERROR_STOP=1",
    ]
    if file_path is not None:
        cmd.extend(["-f", str(file_path)])
        inp = None
    else:
        cmd.extend(["-f", "-"])
        inp = sql
    return subprocess.run(cmd, input=inp, text=True, capture_output=True, encoding="utf-8")


def mint_test_jwt(user_id: str, secret: str) -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "sub": user_id,
            "role": "authenticated",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
        },
        secret,
        algorithm="HS256",
    )


@pytest.fixture(scope="session")
def pg18_test_settings() -> Iterator[tuple[Settings, str]]:
    if not (PG_BIN / "initdb.exe").exists():
        pytest.skip("PostgreSQL 18 binaries not available on host")

    tmp = tempfile.TemporaryDirectory(prefix="navisure_api_pg18_")
    pgdata = Path(tmp.name) / "pgdata"
    pg_log = Path(tmp.name) / "postgres.log"
    jwt_secret = secrets.token_hex(32)

    subprocess.run(
        [
            str(PG_BIN / "initdb.exe"),
            "-D",
            str(pgdata),
            "-U",
            "pgadmin",
            "-A",
            "trust",
            "--encoding=UTF8",
            "--locale=C",
        ],
        check=True,
        capture_output=True,
    )
    try:
        subprocess.run(
            [
                str(PG_BIN / "pg_ctl.exe"),
                "-D",
                str(pgdata),
                "-l",
                str(pg_log),
                "-o",
                f"-p {API_TEST_PORT} -h 127.0.0.1",
                "start",
            ],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
        )
        subprocess.run(
            [
                str(PG_BIN / "createdb.exe"),
                "-h",
                "127.0.0.1",
                "-p",
                str(API_TEST_PORT),
                "-U",
                "pgadmin",
                "navisure_api_test",
            ],
            check=True,
            capture_output=True,
        )
        r = psql_exec(AUTH_LOCAL_SHIM_SQL)
        assert r.returncode == 0, r.stderr
        for mig in sorted(MIGRATIONS_DIR.glob("0*.sql")):
            res = psql_exec(file_path=mig)
            assert res.returncode == 0, f"{mig.name}: {res.stderr}"
        seed = psql_exec(file_path=SEED_FILE)
        assert seed.returncode == 0, seed.stderr

        settings = Settings(
            app_env="test",
            database_url=f"postgresql+asyncpg://pgadmin@127.0.0.1:{API_TEST_PORT}/navisure_api_test",
            database_direct_url=f"postgresql://pgadmin@127.0.0.1:{API_TEST_PORT}/navisure_api_test",
            supabase_jwt_secret=jwt_secret,
        )
        yield settings, jwt_secret
    finally:
        asyncio.run(dispose_all_engines())
        subprocess.run(
            [str(PG_BIN / "pg_ctl.exe"), "-D", str(pgdata), "-m", "immediate", "stop"],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        shutil.rmtree(tmp.name, ignore_errors=True)
