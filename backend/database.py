import sqlite3
import bcrypt
from datetime import datetime

DB_PATH = "hht.db"

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn

def init_db():
    conn = get_db()
    c = conn.cursor()

    # ── USERS ────────────────────────────────────────────────────────────
    c.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id              TEXT PRIMARY KEY,
        username        TEXT UNIQUE NOT NULL,
        password        TEXT NOT NULL,
        role            TEXT NOT NULL CHECK(role IN ('INFRA_MANAGER','TEAM_LEAD','ADMIN')),
        name            TEXT NOT NULL,
        section_id      TEXT,
        employee_code   TEXT,
        active          INTEGER DEFAULT 1,
        created_at      TEXT DEFAULT (datetime('now'))
    )""")

    # ── SECTIONS ─────────────────────────────────────────────────────────
    c.execute("""
    CREATE TABLE IF NOT EXISTS sections (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        floor       TEXT,
        team_lead_id TEXT,
        active      INTEGER DEFAULT 1,
        slug        TEXT
    )""")

    # ── EMPLOYEES ────────────────────────────────────────────────────────
    c.execute("""
    CREATE TABLE IF NOT EXISTS employees (
        id          TEXT PRIMARY KEY,
        emp_code    TEXT UNIQUE NOT NULL,
        name        TEXT NOT NULL,
        section_id  TEXT NOT NULL,
        active      INTEGER DEFAULT 1,
        FOREIGN KEY(section_id) REFERENCES sections(id)
    )""")

    # ── HHT DEVICES ──────────────────────────────────────────────────────
    c.execute("""
    CREATE TABLE IF NOT EXISTS devices (
        id          TEXT PRIMARY KEY,
        device_no   TEXT UNIQUE NOT NULL,
        barcode     TEXT UNIQUE NOT NULL,
        status      TEXT NOT NULL DEFAULT 'AVAILABLE'
                    CHECK(status IN ('AVAILABLE','ISSUED','REPAIR','FAULTY','LOST')),
        section_id  TEXT,
        created_at  TEXT DEFAULT (datetime('now')),
        active      INTEGER DEFAULT 1,
        holder_type TEXT CHECK(holder_type IS NULL OR holder_type IN ('EMPLOYEE','TEAM_LEAD')),
        holder_id   TEXT
    )""")

    # ── ALLOCATIONS (Infra Manager → Team Lead pool) ─────────────────────
    c.execute("""
    CREATE TABLE IF NOT EXISTS allocations (
        id              TEXT PRIMARY KEY,
        doc_no          TEXT UNIQUE NOT NULL,
        date            TEXT NOT NULL,
        shift           TEXT NOT NULL CHECK(shift IN ('MO','AF','NT')),
        section_id      TEXT NOT NULL,
        team_lead_id    TEXT NOT NULL,
        qty             INTEGER NOT NULL,
        allocated_by    TEXT NOT NULL,
        allocated_at    TEXT NOT NULL,
        status          TEXT DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','CLOSED')),
        bin_code        TEXT,
        FOREIGN KEY(section_id)   REFERENCES sections(id),
        FOREIGN KEY(team_lead_id) REFERENCES users(id)
    )""")

    # ── ALLOCATION DEVICES (which devices in each allocation) ────────────
    c.execute("""
    CREATE TABLE IF NOT EXISTS allocation_devices (
        allocation_id TEXT NOT NULL,
        device_id     TEXT NOT NULL,
        PRIMARY KEY(allocation_id, device_id),
        FOREIGN KEY(allocation_id) REFERENCES allocations(id),
        FOREIGN KEY(device_id)     REFERENCES devices(id)
    )""")

    # ── TRANSACTIONS (TL → Employee issue/return) ────────────────────────
    c.execute("""
    CREATE TABLE IF NOT EXISTS transactions (
        id              TEXT PRIMARY KEY,
        doc_no          TEXT UNIQUE NOT NULL,
        date            TEXT NOT NULL,
        shift           TEXT NOT NULL,
        device_id       TEXT NOT NULL,
        employee_id     TEXT NOT NULL,
        section_id      TEXT NOT NULL,
        issued_by       TEXT NOT NULL,
        issue_time      TEXT NOT NULL,
        return_time     TEXT,
        return_by       TEXT,
        status          TEXT DEFAULT 'ISSUED'
                        CHECK(status IN ('ISSUED','RETURNED','MISSING')),
        condition       TEXT CHECK(condition IN ('OK','FAULTY','REPAIR',NULL)),
        remarks         TEXT,
        exception_flag  INTEGER DEFAULT 0,
        issue_bin_code  TEXT,
        return_bin_code TEXT,
        FOREIGN KEY(device_id)   REFERENCES devices(id),
        FOREIGN KEY(employee_id) REFERENCES employees(id),
        FOREIGN KEY(section_id)  REFERENCES sections(id)
    )""")

    # ── RETURNS (Infra Manager receives back from TL) ────────────────────
    c.execute("""
    CREATE TABLE IF NOT EXISTS tl_returns (
        id              TEXT PRIMARY KEY,
        doc_no          TEXT UNIQUE NOT NULL,
        date            TEXT NOT NULL,
        shift           TEXT NOT NULL,
        device_id       TEXT NOT NULL,
        team_lead_id    TEXT NOT NULL,
        section_id      TEXT NOT NULL,
        received_by     TEXT NOT NULL,
        return_time     TEXT NOT NULL,
        condition       TEXT DEFAULT 'OK' CHECK(condition IN ('OK','FAULTY','REPAIR')),
        bin_code        TEXT,
        FOREIGN KEY(device_id)    REFERENCES devices(id),
        FOREIGN KEY(team_lead_id) REFERENCES users(id)
    )""")

    # ── ALERTS ───────────────────────────────────────────────────────────
    c.execute("""
    CREATE TABLE IF NOT EXISTS alerts (
        id          TEXT PRIMARY KEY,
        type        TEXT NOT NULL CHECK(type IN ('CRITICAL','WARNING','INFO')),
        title       TEXT NOT NULL,
        message     TEXT NOT NULL,
        entity_id   TEXT,
        section_id  TEXT,
        resolved    INTEGER DEFAULT 0,
        created_at  TEXT DEFAULT (datetime('now')),
        resolved_at TEXT
    )""")

    _migrate_add_bin_columns(conn)
    _migrate_users_admin_role(conn)
    _migrate_sections_slug(conn)
    _migrate_devices_admin_columns(conn)
    _migrate_users_employee_code(conn)
    conn.commit()
    _seed(conn)
    _ensure_admin_user(conn)
    conn.close()
    print("[OK] Database initialised")


def _migrate_add_bin_columns(conn):
    """Add bin columns to existing SQLite DBs (CREATE IF NOT EXISTS skips new columns)."""
    c = conn.cursor()

    def col_names(table: str):
        return {row[1] for row in c.execute(f"PRAGMA table_info({table})").fetchall()}

    for table, col in (
        ("allocations", "bin_code"),
        ("tl_returns", "bin_code"),
        ("transactions", "issue_bin_code"),
        ("transactions", "return_bin_code"),
    ):
        if col not in col_names(table):
            c.execute(f"ALTER TABLE {table} ADD COLUMN {col} TEXT")


def _migrate_users_admin_role(conn):
    """Allow ADMIN in users.role (SQLite cannot ALTER CHECK — rebuild table)."""
    c = conn.cursor()
    row = c.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='users'",
    ).fetchone()
    if not row or not row[0] or "'ADMIN'" in row[0]:
        return
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        c.execute("ALTER TABLE users RENAME TO users_old")
        c.execute(
            """
            CREATE TABLE users (
                id              TEXT PRIMARY KEY,
                username        TEXT UNIQUE NOT NULL,
                password        TEXT NOT NULL,
                role            TEXT NOT NULL CHECK(role IN ('INFRA_MANAGER','TEAM_LEAD','ADMIN')),
                name            TEXT NOT NULL,
                section_id      TEXT,
                employee_code   TEXT,
                active          INTEGER DEFAULT 1,
                created_at      TEXT DEFAULT (datetime('now'))
            )"""
        )
        c.execute(
            """
            INSERT INTO users(id,username,password,role,name,section_id,employee_code,active,created_at)
            SELECT id,username,password,role,name,section_id,NULL,active,created_at FROM users_old
            """
        )
        c.execute("DROP TABLE users_old")
    finally:
        conn.execute("PRAGMA foreign_keys=ON")


def _migrate_sections_slug(conn):
    c = conn.cursor()
    cols = {r[1] for r in c.execute("PRAGMA table_info(sections)").fetchall()}
    if "slug" not in cols:
        c.execute("ALTER TABLE sections ADD COLUMN slug TEXT")


def _migrate_devices_admin_columns(conn):
    c = conn.cursor()
    cols = {r[1] for r in c.execute("PRAGMA table_info(devices)").fetchall()}
    if "active" not in cols:
        c.execute("ALTER TABLE devices ADD COLUMN active INTEGER DEFAULT 1")
    if "holder_type" not in cols:
        c.execute("ALTER TABLE devices ADD COLUMN holder_type TEXT")
    if "holder_id" not in cols:
        c.execute("ALTER TABLE devices ADD COLUMN holder_id TEXT")


def _migrate_users_employee_code(conn):
    c = conn.cursor()
    cols = {r[1] for r in c.execute("PRAGMA table_info(users)").fetchall()}
    if "employee_code" not in cols:
        c.execute("ALTER TABLE users ADD COLUMN employee_code TEXT")


def _ensure_admin_user(conn):
    """Insert default admin if DB was seeded before ADMIN existed."""
    c = conn.cursor()
    if c.execute("SELECT 1 FROM users WHERE role='ADMIN' LIMIT 1").fetchone():
        return

    def hp(pw):
        return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

    c.execute(
        "INSERT INTO users(id,username,password,role,name,section_id) VALUES(?,?,?,?,?,?)",
        ("ADM001", "ADMIN01", hp("admin123"), "ADMIN", "System Administrator", None),
    )
    conn.commit()
    print("[OK] Default ADMIN user added (ADMIN01 / admin123)")


def _seed(conn):
    c = conn.cursor()
    # Skip if already seeded
    if c.execute("SELECT COUNT(*) FROM users").fetchone()[0] > 0:
        return

    import uuid

    # ── Sections ─────────────────────────────────────────────────────────
    sections = [
        ("SEC001","MSA Section","Ground Floor"),
        ("SEC002","Floor Section","First Floor"),
        ("SEC003","Packing","Ground Floor"),
        ("SEC004","Dispatch","Loading Bay"),
    ]
    for sid, name, floor in sections:
        c.execute("INSERT INTO sections(id,name,floor) VALUES(?,?,?)",(sid,name,floor))

    # ── Users ─────────────────────────────────────────────────────────────
    def hp(pw): return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

    users = [
        ("ADM001","ADMIN01",hp("admin123"),"ADMIN","System Administrator",None),
        ("USR001","INFRA01",hp("infra123"),"INFRA_MANAGER","Venkataraman R",None),
        ("USR002","TL001",  hp("tl123"),  "TEAM_LEAD",    "Rajesh Kumar",  "SEC001"),
        ("USR003","TL_FLOOR_001",hp("tl123"),  "TEAM_LEAD",    "Pradeep K",     "SEC002"),
        ("USR004","TL_PACK_001", hp("tl123"),  "TEAM_LEAD",    "Sunita M",      "SEC003"),
        ("USR005","TL_DISP_001", hp("tl123"),  "TEAM_LEAD",    "Arun D",        "SEC004"),
    ]
    for uid,uname,pw,role,name,sec in users:
        c.execute("INSERT INTO users(id,username,password,role,name,section_id) VALUES(?,?,?,?,?,?)",
                  (uid,uname,pw,role,name,sec))

    # Update section team leads
    c.execute("UPDATE sections SET team_lead_id='USR002' WHERE id='SEC001'")
    c.execute("UPDATE sections SET team_lead_id='USR003' WHERE id='SEC002'")
    c.execute("UPDATE sections SET team_lead_id='USR004' WHERE id='SEC003'")
    c.execute("UPDATE sections SET team_lead_id='USR005' WHERE id='SEC004'")

    # ── Employees ─────────────────────────────────────────────────────────
    employees = [
        ("EMP001","EMP1042","Suresh Kumar","SEC001"),
        ("EMP002","EMP1039","Anitha Devi","SEC001"),
        ("EMP003","EMP1055","Mohan Das","SEC001"),
        ("EMP004","EMP1028","Priya Nair","SEC001"),
        ("EMP005","EMP1067","Kavitha S","SEC001"),
        ("EMP006","EMP1068","Ramesh G","SEC001"),
        ("EMP007","EMP1070","Deepak R","SEC002"),
        ("EMP008","EMP1071","Meena V","SEC002"),
        ("EMP009","EMP1072","Arjun P","SEC003"),
        ("EMP010","EMP1073","Lakshmi N","SEC004"),
    ]
    for eid,code,name,sec in employees:
        c.execute("INSERT INTO employees(id,emp_code,name,section_id) VALUES(?,?,?,?)",(eid,code,name,sec))

    # ── Devices ───────────────────────────────────────────────────────────
    for i in range(1, 49):
        did  = f"DEV{i:03d}"
        dno  = f"HHT-{i:04d}"
        bar  = f"BAR{i:08d}"
        stat = "REPAIR" if i in (2,3) else ("FAULTY" if i in (4,5) else "AVAILABLE")
        c.execute("INSERT INTO devices(id,device_no,barcode,status) VALUES(?,?,?,?)",(did,dno,bar,stat))

    # ── Demo alerts (Alert Centre) ─────────────────────────────────────────
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    demo = [
        ("CRITICAL", "HHT-0019 Not Returned",
         "Issued to Ramesh G · MSA · 09:00. Not yet returned.", "SEC001"),
        ("CRITICAL", "HHT-0042 — Damaged",
         "Reported by TL · Floor Section. Screen cracked — sent for repair.", "SEC002"),
        ("WARNING", "Late Return — 3 Devices (MSA)",
         "HHT-0023, HHT-0031, HHT-0044 still out. Expected return by 20:00", "SEC001"),
        ("WARNING", "Low Battery — HHT-0009",
         "Battery at 8% · MSA. Currently issued to Mohan Das", "SEC001"),
        ("INFO", "New HHT Pool Allocated",
         "IT Infra allocated 15 HHTs to your section. Ready for morning shift issue.", "SEC001"),
        ("INFO", "Daily Report Generated",
         "SAP audit report ready. 38 transactions · 100% return rate.", None),
        ("INFO", "HHT-0002 Under Repair",
         "In repair since 06 Apr 2026. Expected return: 10 Apr 2026", "SEC001"),
    ]
    for typ, title, msg, sec in demo:
        aid = str(uuid.uuid4())
        c.execute(
            "INSERT INTO alerts(id,type,title,message,entity_id,section_id) VALUES(?,?,?,?,?,?)",
            (aid, typ, title, msg, None, sec),
        )
    c.execute(
        "INSERT INTO alerts(id,type,title,message,entity_id,section_id,resolved,resolved_at) VALUES(?,?,?,?,?,?,1,?)",
        (str(uuid.uuid4()), "INFO", "HHT-0011 — Returned (Late)",
         "Ramesh D · Floor · Returned 19:48", None, "SEC001", now),
    )
    c.execute(
        "INSERT INTO alerts(id,type,title,message,entity_id,section_id,resolved,resolved_at) VALUES(?,?,?,?,?,?,1,?)",
        (str(uuid.uuid4()), "INFO", "HHT-0007 Sync Completed",
         "3 offline transactions synced to SAP", None, None, now),
    )

    conn.commit()
    print("[OK] Seed data inserted")

if __name__ == "__main__":
    init_db()
