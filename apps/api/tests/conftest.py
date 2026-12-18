"""Shared ephemeral PostgreSQL 18 fixture and JWT test helpers for NaviSuRe API suites."""

from __future__ import annotations

import asyncio
import os
import secrets
import shutil
import subprocess
import tempfile
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

import jwt
import psycopg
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
    ci_db_url = os.getenv("CI_DATABASE_URL", "").strip()
    if ci_db_url:
        content = file_path.read_text(encoding="utf-8") if file_path is not None else (sql or "")
        try:
            with psycopg.connect(ci_db_url, autocommit=True) as conn:
                cur = conn.execute(content)
                out = ""
                while True:
                    if cur.description is not None:
                        rows = cur.fetchall()
                        out = "\n".join(
                            "|".join("" if v is None else str(v) for v in row) for row in rows
                        )
                    if not cur.nextset():
                        break
            return subprocess.CompletedProcess(
                args=["psycopg"], returncode=0, stdout=out, stderr=""
            )
        except Exception as exc:  # noqa: BLE001
            return subprocess.CompletedProcess(
                args=["psycopg"], returncode=1, stdout="", stderr=str(exc)
            )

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
            "aud": "authenticated",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
        },
        secret,
        algorithm="HS256",
    )


def _apply_sql_files_via_psycopg(conn_str: str) -> None:
    """Apply auth shim, migrations 0001..0012, and seeds onto a fresh PostgreSQL DB (Ubuntu CI)."""
    with psycopg.connect(conn_str, autocommit=True) as conn:
        # Ensure clean idempotent schema reset on CI service
        conn.execute(
            "DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS auth CASCADE; CREATE SCHEMA public;"
        )
        conn.execute(
            "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN CREATE ROLE postgres SUPERUSER; END IF; END $$; GRANT USAGE ON SCHEMA public TO postgres, PUBLIC;"
        )
        conn.execute(AUTH_LOCAL_SHIM_SQL)
        for mig in sorted(MIGRATIONS_DIR.glob("0*.sql")):
            conn.execute(mig.read_text(encoding="utf-8"))
        conn.execute(SEED_FILE.read_text(encoding="utf-8"))


@pytest.fixture(scope="session")
def pg18_test_settings() -> Iterator[tuple[Settings, str]]:
    ci_db_url = os.getenv("CI_DATABASE_URL", "").strip()
    if ci_db_url:
        jwt_secret = secrets.token_hex(32)
        _apply_sql_files_via_psycopg(ci_db_url)
        async_url = ci_db_url.replace("postgresql://", "postgresql+asyncpg://", 1)
        settings = Settings(
            app_env="test",
            database_url=async_url,
            database_direct_url=ci_db_url,
            supabase_url="http://localhost:54321",
            supabase_jwks_url="http://localhost:54321/auth/v1/.well-known/jwks.json",
            supabase_anon_key="",
            supabase_service_role_key="",
            supabase_jwt_secret=jwt_secret,
            google_oauth_client_id="",
            resend_api_key="",
            olostep_api_key="",
            sarvam_api_key="",
            ml_worker_url="",
            hf_token="",
            n8n_webhook_secret="",
            redis_url="",
        )
        try:
            yield settings, jwt_secret
        finally:
            asyncio.run(dispose_all_engines())
        return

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
            supabase_url="http://localhost:54321",
            supabase_jwks_url="http://localhost:54321/auth/v1/.well-known/jwks.json",
            supabase_anon_key="",
            supabase_service_role_key="",
            supabase_jwt_secret=jwt_secret,
            google_oauth_client_id="",
            resend_api_key="",
            olostep_api_key="",
            sarvam_api_key="",
            ml_worker_url="",
            hf_token="",
            n8n_webhook_secret="",
            redis_url="",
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
