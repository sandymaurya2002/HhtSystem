"""
HHT User Management System — Backend API
Stack : Python 3.10+ · Flask · SQLite · JWT
Run   : python app.py
"""

import os, uuid
from datetime import datetime, timezone
from functools import wraps
from urllib.parse import unquote

from flask import Flask, request, jsonify, g
from werkzeug.exceptions import HTTPException
from flask_cors import CORS
from flask_jwt_extended import (
    JWTManager, create_access_token, jwt_required,
    get_jwt_identity, get_jwt
)
import bcrypt

from database import get_db, init_db

# ─── App setup ───────────────────────────────────────────────────────────────
app = Flask(__name__)
app.config["JWT_SECRET_KEY"]        = os.getenv("JWT_SECRET", "hht_super_secret_2026")
app.config["JWT_ACCESS_TOKEN_EXPIRES"] = False   # token never expires (set short in prod)
CORS(app, resources={r"/api/*": {"origins": "*"}})
jwt = JWTManager(app)

# Create tables when using `flask run` / gunicorn — not only `python app.py`
init_db()


@app.errorhandler(Exception)
def _json_errors(e):
    """Return JSON for API errors (mobile client expects JSON, not HTML 500)."""
    if isinstance(e, HTTPException):
        return jsonify(
            {"success": False, "message": e.description or str(e)},
        ), e.code
    import traceback
    traceback.print_exc()
    return jsonify({"success": False, "message": str(e)}), 500


# ─── Helpers ─────────────────────────────────────────────────────────────────
def now_str(): return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
def today():   return datetime.now().strftime("%Y-%m-%d")

# Legacy DBs may have allocations.status NULL; treat as ACTIVE (same as default).
def _alloc_active_sql(alias="a"):
    return f"({alias}.status IS NULL OR {alias}.status='ACTIVE')"

def gen_doc(prefix):
    ts = datetime.now().strftime("%Y%m%d%H%M%S")
    return f"Z{prefix}{ts}{str(uuid.uuid4())[:4].upper()}"

def rows_to_list(rows): return [dict(r) for r in rows]

def role_required(*roles):
    def decorator(fn):
        @wraps(fn)
        @jwt_required()
        def wrapper(*args, **kwargs):
            claims = get_jwt()
            if claims.get("role") not in roles:
                return jsonify({"success": False, "message": "Unauthorized"}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator

def ok(data=None, message="Success", **kwargs):
    r = {"success": True, "message": message}
    if data is not None: r["data"] = data
    r.update(kwargs)
    return jsonify(r), 200

def err(message, code=400):
    return jsonify({"success": False, "message": message}), code


def user_row_for_json(row):
    """Build JSON-safe user dict (never expose password hash; avoid bytes in JSON)."""
    if row is None:
        return {}
    out = {}
    for k in row.keys():
        if k == "password":
            continue
        v = row[k]
        if isinstance(v, bytes):
            v = v.decode("utf-8", errors="replace")
        out[k] = v
    return out


# ─────────────────────────────────────────────────────────────────────────────
# HEALTH (no auth — verify PC / emulator can reach this server on port 5000)
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/api/health", methods=["GET"])
def health():
    return ok({"status": "ok", "admin_api": True}, "HHT backend up")


# ─────────────────────────────────────────────────────────────────────────────
# AUTH
# ─────────────────────────────────────────────────────────────────────────────
def _canonical_login_username(raw: str) -> str:
    """Map older / typo usernames to current seed usernames (see database.py _seed)."""
    key = raw.strip().lower().replace("-", "_").replace(" ", "")
    aliases = {
        "infra_mgr_01": "INFRA01",
        "inframgr01": "INFRA01",
        "tl_msa_001": "TL001",
        "tlmsa001": "TL001",
        "tl_msa_01": "TL001",
    }
    return aliases.get(key, raw.strip())


@app.route("/api/auth/login", methods=["POST"])
def login():
    body = request.get_json() or {}
    raw_user = (body.get("username") or "").strip()
    password = (body.get("password") or "").strip()
    if not raw_user or not password:
        return err("Username and password required")

    canon = _canonical_login_username(raw_user)
    # Try as typed, then canonical alias (handles old DB rows + new seed names).
    to_try = []
    seen = set()
    for u in (raw_user, canon):
        lk = u.lower()
        if u and lk not in seen:
            seen.add(lk)
            to_try.append(u)

    db = get_db()
    row = None
    for u in to_try:
        row = db.execute(
            "SELECT u.*, s.name as section_name FROM users u "
            "LEFT JOIN sections s ON s.id = u.section_id "
            "WHERE LOWER(u.username) = LOWER(?) AND u.active=1",
            (u,),
        ).fetchone()
        if row:
            break
    db.close()

    if not row:
        return err("Invalid credentials", 401)

    stored_hash = row["password"]
    if isinstance(stored_hash, str):
        stored_hash = stored_hash.encode("utf-8")
    if not bcrypt.checkpw(password.encode("utf-8"), stored_hash):
        return err("Invalid credentials", 401)

    identity = row["id"]
    extra = {"role": row["role"], "name": row["name"],
             "section_id": row["section_id"], "section_name": row["section_name"]}
    token = create_access_token(identity=identity, additional_claims=extra)
    return ok({"token": token, "user": user_row_for_json(row)}, "Login successful")


@app.route("/api/auth/me", methods=["GET"])
@jwt_required()
def me():
    uid = get_jwt_identity()
    db  = get_db()
    row = db.execute(
        "SELECT u.id,u.username,u.role,u.name,u.section_id,s.name as section_name "
        "FROM users u LEFT JOIN sections s ON s.id=u.section_id WHERE u.id=?", (uid,)
    ).fetchone()
    db.close()
    return ok(dict(row))


# ─────────────────────────────────────────────────────────────────────────────
# MASTER DATA — Sections, Employees, Devices
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/api/sections", methods=["GET"])
@jwt_required()
def get_sections():
    db   = get_db()
    rows = db.execute(
        "SELECT s.*, u.name as tl_name FROM sections s "
        "LEFT JOIN users u ON u.id=s.team_lead_id WHERE s.active=1"
    ).fetchall()
    db.close()
    return ok(rows_to_list(rows))


@app.route("/api/employees", methods=["GET"])
@jwt_required()
def get_employees():
    claims     = get_jwt()
    section_id = request.args.get("section_id")

    if claims.get("role") == "TEAM_LEAD":
        tl_sec = claims.get("section_id") or ""
        if not tl_sec:
            return ok([])
        if section_id and section_id != tl_sec:
            return err("section_id must be your assigned section", 403)
        section_id = tl_sec

    db = get_db()
    if section_id:
        rows = db.execute(
            "SELECT * FROM employees WHERE section_id=? AND active=1 ORDER BY name",
            (section_id,),
        ).fetchall()
    else:
        rows = db.execute(
            "SELECT e.*, s.name as section_name FROM employees e "
            "JOIN sections s ON s.id=e.section_id WHERE e.active=1 ORDER BY e.name"
        ).fetchall()
    db.close()
    return ok(rows_to_list(rows))


@app.route("/api/devices", methods=["GET"])
@jwt_required()
def get_devices():
    status = request.args.get("status")          # filter e.g. AVAILABLE
    section_id = request.args.get("section_id")
    db = get_db()
    q  = "SELECT * FROM devices WHERE (active IS NULL OR active=1)"
    params = []
    if status:
        q += " AND status=?"; params.append(status)
    if section_id:
        q += " AND (section_id=? OR section_id IS NULL)"; params.append(section_id)
    rows = db.execute(q + " ORDER BY device_no", params).fetchall()
    db.close()
    return ok(rows_to_list(rows))


@app.route("/api/devices/scan/<barcode>", methods=["GET"])
@jwt_required()
def scan_device(barcode):
    db  = get_db()
    row = db.execute("SELECT * FROM devices WHERE barcode=?", (barcode,)).fetchone()
    if not row:
        db.close()
        return err("Device not found", 404)
    if dict(row).get("active") == 0:
        db.close()
        return err("Device not found", 404)
    db.close()
    return ok(dict(row))


@app.route("/api/devices/lookup/<device_no>", methods=["GET"])
@jwt_required()
def lookup_device(device_no):
    db  = get_db()
    row = db.execute("SELECT * FROM devices WHERE device_no=?", (device_no,)).fetchone()
    if not row:
        db.close()
        return err("Device not found", 404)
    if dict(row).get("active") == 0:
        db.close()
        return err("Device not found", 404)
    db.close()
    return ok(dict(row))


# ─────────────────────────────────────────────────────────────────────────────
# ALLOCATIONS  (Infra Manager → Team Lead)
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/api/allocations", methods=["POST"])
@role_required("INFRA_MANAGER", "ADMIN")
def create_allocation():
    body       = request.get_json() or {}
    section_id = body.get("section_id")
    tl_id      = body.get("team_lead_id")
    shift      = body.get("shift")
    qty        = body.get("qty")
    device_ids = body.get("device_ids", [])   # list of device IDs to allocate
    date_raw   = body.get("date")
    bin_code   = (body.get("bin_code") or "").strip()

    if not all([section_id, tl_id, shift, qty]):
        return err("section_id, team_lead_id, shift and qty are required")
    if not bin_code:
        return err("bin_code is required")
    if shift not in ("MO","AF","NT"):
        return err("shift must be MO, AF or NT")
    if not device_ids or len(device_ids) != int(qty):
        return err("device_ids list length must match qty")

    if date_raw:
        try:
            datetime.strptime(str(date_raw), "%Y-%m-%d")
        except ValueError:
            return err("date must be YYYY-MM-DD")
        alloc_date = str(date_raw)
    else:
        alloc_date = today()

    uid    = get_jwt_identity()
    db     = get_db()

    # Validate all devices available
    for did in device_ids:
        row = db.execute("SELECT status FROM devices WHERE id=?", (did,)).fetchone()
        if not row or row["status"] != "AVAILABLE":
            db.close()
            return err(f"Device {did} is not available")

    alloc_id = str(uuid.uuid4())
    doc_no   = gen_doc("ALLOC")
    now      = now_str()

    db.execute(
        "INSERT INTO allocations(id,doc_no,date,shift,section_id,team_lead_id,qty,allocated_by,allocated_at,bin_code) "
        "VALUES(?,?,?,?,?,?,?,?,?,?)",
        (alloc_id, doc_no, alloc_date, shift, section_id, tl_id, qty, uid, now, bin_code)
    )
    for did in device_ids:
        db.execute("INSERT INTO allocation_devices(allocation_id,device_id) VALUES(?,?)", (alloc_id, did))
        db.execute("UPDATE devices SET status='ISSUED', section_id=? WHERE id=?", (section_id, did))

    db.commit()

    # Fetch labels for response
    tl = db.execute("SELECT name FROM users WHERE id=?", (tl_id,)).fetchone()
    sec = db.execute("SELECT name FROM sections WHERE id=?", (section_id,)).fetchone()
    mgr = db.execute("SELECT username FROM users WHERE id=?", (uid,)).fetchone()
    db.close()

    return ok({
        "doc_no": doc_no, "allocation_id": alloc_id,
        "tl_name": tl["name"] if tl else "", "section": sec["name"] if sec else "",
        "shift": shift, "qty": int(qty), "allocated_at": now,
        "allocated_by_username": mgr["username"] if mgr else "",
        "bin_code": bin_code,
    }, "Allocation confirmed")


@app.route("/api/allocations", methods=["GET"])
@jwt_required()
def list_allocations():
    claims     = get_jwt()
    date_param = request.args.get("date", today())
    db         = get_db()

    if claims["role"] == "TEAM_LEAD":
        uid  = get_jwt_identity()
        rows = db.execute(
            "SELECT a.*, s.name as section_name, u.name as tl_name "
            "FROM allocations a JOIN sections s ON s.id=a.section_id "
            "JOIN users u ON u.id=a.team_lead_id "
            "WHERE a.team_lead_id=? AND a.date=? ORDER BY a.allocated_at DESC",
            (uid, date_param)
        ).fetchall()
    else:
        rows = db.execute(
            "SELECT a.*, s.name as section_name, u.name as tl_name "
            "FROM allocations a JOIN sections s ON s.id=a.section_id "
            "JOIN users u ON u.id=a.team_lead_id "
            "WHERE a.date=? ORDER BY a.allocated_at DESC",
            (date_param,)
        ).fetchall()
    db.close()
    return ok(rows_to_list(rows))


@app.route("/api/allocations/<alloc_id>/devices", methods=["GET"])
@jwt_required()
def allocation_devices(alloc_id):
    db   = get_db()
    rows = db.execute(
        "SELECT d.* FROM devices d "
        "JOIN allocation_devices ad ON ad.device_id=d.id "
        "WHERE ad.allocation_id=?", (alloc_id,)
    ).fetchall()
    db.close()
    return ok(rows_to_list(rows))


# ─────────────────────────────────────────────────────────────────────────────
# TRANSACTIONS  (Team Lead issues to employee)
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/api/transactions/issue", methods=["POST"])
@role_required("TEAM_LEAD", "INFRA_MANAGER", "ADMIN")
def issue_hht():
    body        = request.get_json() or {}
    device_id   = body.get("device_id")
    employee_id = body.get("employee_id")
    section_id  = body.get("section_id")
    shift       = body.get("shift")
    date_raw    = body.get("date")
    issue_bin   = (body.get("issue_bin_code") or body.get("bin_code") or "").strip()

    if not all([device_id, employee_id, section_id, shift]):
        return err("device_id, employee_id, section_id, shift are required")
    if not issue_bin:
        return err("issue_bin_code is required")

    if shift not in ("MO","AF","NT"):
        return err("shift must be MO, AF or NT")

    if date_raw:
        try:
            datetime.strptime(str(date_raw), "%Y-%m-%d")
        except ValueError:
            return err("date must be YYYY-MM-DD")
        tx_date = str(date_raw)
    else:
        tx_date = today()

    claims = get_jwt()
    if claims.get("role") == "TEAM_LEAD":
        tl_sec = claims.get("section_id") or ""
        if not tl_sec or section_id != tl_sec:
            return err("section_id must be your assigned section", 403)

    uid = get_jwt_identity()
    db  = get_db()

    emp_chk = db.execute(
        "SELECT section_id FROM employees WHERE id=? AND active=1", (employee_id,)
    ).fetchone()
    if not emp_chk:
        db.close(); return err("Employee not found", 404)
    if emp_chk["section_id"] != section_id:
        db.close(); return err("Employee does not belong to this section", 400)

    # Duplicate checks
    dup_dev = db.execute(
        "SELECT id FROM transactions WHERE device_id=? AND status='ISSUED'", (device_id,)
    ).fetchone()
    if dup_dev:
        db.close(); return err("This HHT is already issued to another employee")

    dup_emp = db.execute(
        "SELECT id FROM transactions WHERE employee_id=? AND status='ISSUED'", (employee_id,)
    ).fetchone()
    if dup_emp:
        db.close(); return err("This employee already has an HHT assigned")

    dev = db.execute("SELECT status FROM devices WHERE id=?", (device_id,)).fetchone()
    if not dev:
        db.close(); return err("Device not found", 404)
    if dev["status"] not in ("AVAILABLE","ISSUED"):
        db.close(); return err(f"Device is {dev['status']} and cannot be issued")

    tx_id   = str(uuid.uuid4())
    doc_no  = gen_doc("TXN")
    now     = now_str()

    db.execute(
        "INSERT INTO transactions(id,doc_no,date,shift,device_id,employee_id,section_id,issued_by,issue_time,issue_bin_code) "
        "VALUES(?,?,?,?,?,?,?,?,?,?)",
        (tx_id, doc_no, tx_date, shift, device_id, employee_id, section_id, uid, now, issue_bin)
    )
    db.execute("UPDATE devices SET status='ISSUED' WHERE id=?", (device_id,))
    db.commit()

    emp = db.execute("SELECT name,emp_code FROM employees WHERE id=?", (employee_id,)).fetchone()
    dev_row = db.execute("SELECT device_no FROM devices WHERE id=?", (device_id,)).fetchone()
    sec_row = db.execute("SELECT name FROM sections WHERE id=?", (section_id,)).fetchone()
    db.close()

    return ok({
        "doc_no": doc_no,
        "transaction_id": tx_id,
        "device_id": device_id,
        "employee_id": employee_id,
        "section_id": section_id,
        "device_no": dev_row["device_no"] if dev_row else "",
        "employee_name": emp["name"] if emp else "",
        "emp_code": emp["emp_code"] if emp else "",
        "section_name": sec_row["name"] if sec_row else "",
        "issue_date": tx_date,
        "issue_time": now,
        "shift": shift,
        "issue_bin_code": issue_bin,
    }, "HHT issued successfully")


@app.route("/api/transactions/return-preview/<path:raw>", methods=["GET"])
@role_required("TEAM_LEAD", "INFRA_MANAGER", "ADMIN")
def employee_return_preview(raw):
    """Open ISSUED transaction for device (TL must match section). Barcode or device_no."""
    key = unquote(raw).strip()
    if not key:
        return err("device_no or barcode required", 400)
    claims = get_jwt()
    db = get_db()
    dev = db.execute(
        "SELECT * FROM devices WHERE device_no=? OR barcode=?",
        (key, key),
    ).fetchone()
    if not dev:
        db.close()
        return err("Device not found", 404)
    tx = db.execute(
        "SELECT t.*, e.name as emp_name, e.emp_code, s.name as section_name "
        "FROM transactions t "
        "JOIN employees e ON e.id=t.employee_id "
        "JOIN sections s ON s.id=t.section_id "
        "WHERE t.device_id=? AND t.status='ISSUED' ORDER BY t.issue_time DESC LIMIT 1",
        (dev["id"],),
    ).fetchone()
    if not tx:
        db.close()
        return err("No open transaction found for this device", 404)
    if claims["role"] == "TEAM_LEAD" and tx["section_id"] != claims.get("section_id"):
        db.close()
        return err("This HHT is not issued in your section", 403)
    now = now_str()
    try:
        issued_dt = datetime.strptime(tx["issue_time"], "%Y-%m-%d %H:%M:%S")
        return_dt = datetime.strptime(now, "%Y-%m-%d %H:%M:%S")
        diff = return_dt - issued_dt
        total_mins = int(diff.total_seconds() // 60)
        duration = f"{total_mins//60}h {total_mins%60}m"
    except Exception:
        duration = "N/A"
    db.close()
    return ok({
        "device_no":       dev["device_no"],
        "employee_name":   tx["emp_name"],
        "emp_code":        tx["emp_code"],
        "section_name":    tx["section_name"],
        "issue_time":      tx["issue_time"],
        "shift":           tx["shift"],
        "duration":        duration,
    })


@app.route("/api/transactions/return", methods=["POST"])
@role_required("TEAM_LEAD", "INFRA_MANAGER", "ADMIN")
def return_hht():
    body      = request.get_json() or {}
    device_no = body.get("device_no")
    condition = body.get("condition", "OK")
    remarks   = body.get("remarks","")
    ret_bin   = (body.get("return_bin_code") or body.get("bin_code") or "").strip()

    if not device_no:
        return err("device_no is required")
    if not ret_bin:
        return err("return_bin_code is required")
    if condition not in ("OK","FAULTY","REPAIR"):
        return err("condition must be OK, FAULTY or REPAIR")

    uid = get_jwt_identity()
    claims = get_jwt()
    db  = get_db()

    dev = db.execute(
        "SELECT * FROM devices WHERE device_no=? OR barcode=?",
        (device_no, device_no),
    ).fetchone()
    if not dev:
        db.close(); return err("Device not found", 404)

    tx = db.execute(
        "SELECT t.*, e.name as emp_name, e.emp_code FROM transactions t "
        "JOIN employees e ON e.id=t.employee_id "
        "WHERE t.device_id=? AND t.status='ISSUED' ORDER BY t.issue_time DESC LIMIT 1",
        (dev["id"],)
    ).fetchone()
    if not tx:
        db.close(); return err("No open transaction found for this device")

    if claims["role"] == "TEAM_LEAD" and tx["section_id"] != claims.get("section_id"):
        db.close()
        return err("This HHT is not issued in your section", 403)

    now     = now_str()
    new_status = "AVAILABLE" if condition == "OK" else condition  # FAULTY or REPAIR

    db.execute(
        "UPDATE transactions SET status='RETURNED',return_time=?,return_by=?,condition=?,remarks=?,return_bin_code=? WHERE id=?",
        (now, uid, condition, remarks, ret_bin, tx["id"])
    )
    db.execute("UPDATE devices SET status=? WHERE id=?", (new_status, dev["id"]))
    db.commit()

    # Calculate duration
    try:
        issued_dt  = datetime.strptime(tx["issue_time"], "%Y-%m-%d %H:%M:%S")
        return_dt  = datetime.strptime(now, "%Y-%m-%d %H:%M:%S")
        diff       = return_dt - issued_dt
        total_mins = int(diff.total_seconds() // 60)
        duration   = f"{total_mins//60}h {total_mins%60}m"
    except Exception:
        duration = "N/A"

    sid = tx["section_id"]
    date_param = today()
    issued_out = db.execute(
        "SELECT COUNT(*) FROM transactions WHERE section_id=? AND date=? AND status='ISSUED'",
        (sid, date_param),
    ).fetchone()[0]
    returned_cnt = db.execute(
        "SELECT COUNT(*) FROM transactions WHERE section_id=? AND date=? AND status='RETURNED'",
        (sid, date_param),
    ).fetchone()[0]
    sec_row = db.execute(
        "SELECT name FROM sections WHERE id=?", (sid,),
    ).fetchone()
    rec_row = db.execute(
        "SELECT username FROM users WHERE id=?", (uid,),
    ).fetchone()
    db.close()

    return ok({
        "doc_no": gen_doc("RET"), "transaction_id": tx["id"],
        "device_no": dev["device_no"], "employee_name": tx["emp_name"],
        "emp_code": tx["emp_code"], "section_id": tx["section_id"],
        "section_name": sec_row["name"] if sec_row else "",
        "issue_time": tx["issue_time"], "return_time": now,
        "duration": duration, "condition": condition,
        "recorded_by_username": rec_row["username"] if rec_row else uid,
        "progress_returned": int(returned_cnt),
        "progress_total": int(issued_out + returned_cnt),
        "progress_pending": int(issued_out),
        "return_bin_code": ret_bin,
    }, "HHT returned successfully")


@app.route("/api/transactions", methods=["GET"])
@jwt_required()
def list_transactions():
    claims     = get_jwt()
    date_param = request.args.get("date", today())
    section_id = request.args.get("section_id")
    status     = request.args.get("status")
    db         = get_db()

    q = ("SELECT t.*, d.device_no, e.name as emp_name, e.emp_code, s.name as section_name "
         "FROM transactions t JOIN devices d ON d.id=t.device_id "
         "JOIN employees e ON e.id=t.employee_id "
         "JOIN sections s ON s.id=t.section_id "
         "WHERE t.date=?")
    params = [date_param]

    if claims["role"] == "TEAM_LEAD":
        q += " AND t.section_id=?"; params.append(claims.get("section_id",""))
    elif section_id:
        q += " AND t.section_id=?"; params.append(section_id)

    if status:
        q += " AND t.status=?"; params.append(status)

    q += " ORDER BY t.issue_time DESC"
    rows = db.execute(q, params).fetchall()
    db.close()
    return ok(rows_to_list(rows))


@app.route("/api/transactions/<tx_id>", methods=["GET"])
@jwt_required()
def get_transaction(tx_id):
    db  = get_db()
    row = db.execute(
        "SELECT t.*, d.device_no, e.name as emp_name, e.emp_code, s.name as section_name "
        "FROM transactions t JOIN devices d ON d.id=t.device_id "
        "JOIN employees e ON e.id=t.employee_id "
        "JOIN sections s ON s.id=t.section_id "
        "WHERE t.id=?", (tx_id,)
    ).fetchone()
    db.close()
    if not row: return err("Transaction not found", 404)
    return ok(dict(row))


# ─────────────────────────────────────────────────────────────────────────────
# TL RETURNS TO INFRA MANAGER
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/api/tl-returns/summary", methods=["GET"])
@role_required("INFRA_MANAGER", "ADMIN")
def tl_return_summary():
    """Devices in today’s active allocations vs TL returns recorded today."""
    date_param = request.args.get("date", today())
    db = get_db()
    allocated = db.execute(
        "SELECT COUNT(*) FROM allocation_devices ad "
        "JOIN allocations a ON a.id=ad.allocation_id "
        f"WHERE a.date=? AND {_alloc_active_sql('a')}",
        (date_param,),
    ).fetchone()[0]
    returned = db.execute(
        "SELECT COUNT(*) FROM tl_returns WHERE date=?", (date_param,)
    ).fetchone()[0]
    pending = max(0, allocated - returned)
    db.close()
    return ok({"issued": allocated, "returned": returned, "pending": pending})


@app.route("/api/tl-returns/preview/<path:raw>", methods=["GET"])
@role_required("INFRA_MANAGER", "ADMIN")
def tl_return_preview(raw):
    """Resolve barcode or device_no; require active allocation today and no return yet."""
    key = unquote(raw).strip()
    if not key:
        return err("device_no or barcode required", 400)
    db = get_db()
    dev = db.execute(
        "SELECT * FROM devices WHERE device_no=? OR barcode=?",
        (key, key),
    ).fetchone()
    if not dev:
        db.close()
        return err("Device not found", 404)

    done = db.execute(
        "SELECT 1 FROM tl_returns WHERE device_id=? AND date=?",
        (dev["id"], today()),
    ).fetchone()
    if done:
        db.close()
        return err("Return already recorded for this device today", 400)

    row = db.execute(
        "SELECT d.device_no, d.barcode, d.status as device_status, a.allocated_at, "
        "u.name as tl_name, u.username as tl_username, s.name as section_name, "
        "a.team_lead_id, a.section_id "
        "FROM devices d "
        "JOIN allocation_devices ad ON ad.device_id=d.id "
        f"JOIN allocations a ON a.id=ad.allocation_id AND a.date=? AND {_alloc_active_sql('a')} "
        "JOIN sections s ON s.id=a.section_id "
        "JOIN users u ON u.id=a.team_lead_id "
        "WHERE d.id=? "
        "ORDER BY a.allocated_at DESC LIMIT 1",
        (today(), dev["id"]),
    ).fetchone()
    db.close()
    if not row:
        return err("No active TL allocation for this device today", 404)
    return ok(dict(row))


@app.route("/api/tl-returns", methods=["POST"])
@role_required("INFRA_MANAGER", "ADMIN")
def tl_return():
    body      = request.get_json() or {}
    device_no = body.get("device_no")
    condition = body.get("condition", "OK")
    shift     = body.get("shift", "MO")
    bin_code  = (body.get("bin_code") or "").strip()

    if not device_no:
        return err("device_no is required")
    if not bin_code:
        return err("bin_code is required")
    if condition not in ("OK", "FAULTY", "REPAIR"):
        return err("condition must be OK, FAULTY or REPAIR")

    uid = get_jwt_identity()
    db  = get_db()

    dev = db.execute(
        "SELECT * FROM devices WHERE device_no=?", (device_no,)
    ).fetchone()
    if not dev:
        db.close()
        return err("Device not found", 404)

    dup = db.execute(
        "SELECT 1 FROM tl_returns WHERE device_id=? AND date=?",
        (dev["id"], today()),
    ).fetchone()
    if dup:
        db.close()
        return err("Return already recorded for this device today", 400)

    # Find current allocation
    alloc = db.execute(
        "SELECT a.*, ad.device_id FROM allocations a "
        "JOIN allocation_devices ad ON ad.allocation_id=a.id "
        f"WHERE ad.device_id=? AND a.date=? AND {_alloc_active_sql('a')} "
        "ORDER BY a.allocated_at DESC LIMIT 1",
        (dev["id"], today()),
    ).fetchone()
    if not alloc:
        db.close()
        return err("No active TL allocation for this device today", 400)

    ret_id  = str(uuid.uuid4())
    doc_no  = gen_doc("RET")
    now     = now_str()
    tl_id   = alloc["team_lead_id"] if alloc else None
    sec_id  = alloc["section_id"] if alloc else dev["section_id"]

    new_status = "AVAILABLE" if condition == "OK" else condition

    db.execute(
        "INSERT INTO tl_returns(id,doc_no,date,shift,device_id,team_lead_id,section_id,received_by,return_time,condition,bin_code) "
        "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        (ret_id, doc_no, today(), shift, dev["id"], tl_id, sec_id, uid, now, condition, bin_code),
    )
    db.execute(
        "UPDATE devices SET status=?, section_id=NULL WHERE id=?",
        (new_status, dev["id"]),
    )
    db.commit()

    tl  = db.execute("SELECT name FROM users WHERE id=?", (tl_id,)).fetchone() if tl_id else None
    sec = db.execute("SELECT name FROM sections WHERE id=?", (sec_id,)).fetchone() if sec_id else None
    mgr = db.execute("SELECT username FROM users WHERE id=?", (uid,)).fetchone()

    date_param = today()
    allocated = db.execute(
        "SELECT COUNT(*) FROM allocation_devices ad "
        "JOIN allocations a ON a.id=ad.allocation_id "
        f"WHERE a.date=? AND {_alloc_active_sql('a')}",
        (date_param,),
    ).fetchone()[0]
    returned_cnt = db.execute(
        "SELECT COUNT(*) FROM tl_returns WHERE date=?", (date_param,)
    ).fetchone()[0]
    pending = max(0, allocated - returned_cnt)
    db.close()

    return ok(
        {
            "doc_no": doc_no,
            "device_no": device_no,
            "tl_name": tl["name"] if tl else "Unknown",
            "section_name": sec["name"] if sec else "",
            "condition": condition,
            "return_time": now,
            "received_by": uid,
            "received_by_username": mgr["username"] if mgr else "",
            "progress_returned": returned_cnt,
            "progress_total": allocated,
            "progress_pending": pending,
            "bin_code": bin_code,
        },
        "Return recorded",
    )


@app.route("/api/tl-returns/overview", methods=["GET"])
@role_required("INFRA_MANAGER", "ADMIN")
def tl_return_overview():
    date_param = request.args.get("date", today())
    shift      = request.args.get("shift")
    db         = get_db()

    # All allocations for the day
    q = ("SELECT a.id, a.qty, a.shift, a.section_id, a.team_lead_id, "
         "s.name as section_name, u.name as tl_name "
         "FROM allocations a JOIN sections s ON s.id=a.section_id "
         "JOIN users u ON u.id=a.team_lead_id "
         "WHERE a.date=?")
    params = [date_param]
    if shift:
        q += " AND a.shift=?"; params.append(shift)
    allocs = db.execute(q, params).fetchall()

    result = []
    for a in allocs:
        returned_count = db.execute(
            "SELECT COUNT(*) FROM tl_returns WHERE date=? AND section_id=? AND team_lead_id=?",
            (date_param, a["section_id"], a["team_lead_id"])
        ).fetchone()[0]
        pending = a["qty"] - returned_count
        result.append({
            "allocation_id": a["id"], "tl_name": a["tl_name"],
            "section_name": a["section_name"], "shift": a["shift"],
            "qty": a["qty"], "returned": returned_count,
            "pending": pending,
            "status": "DONE" if pending == 0 else ("ALERT" if pending > 1 else "1 LEFT")
        })

    db.close()
    return ok(result)


# ─────────────────────────────────────────────────────────────────────────────
# DASHBOARD / KPIs
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/api/dashboard/infra", methods=["GET"])
@role_required("INFRA_MANAGER", "ADMIN")
def dashboard_infra():
    date_param = request.args.get("date", today())
    db = get_db()

    total     = db.execute("SELECT COUNT(*) FROM devices").fetchone()[0]
    available = db.execute("SELECT COUNT(*) FROM devices WHERE status='AVAILABLE'").fetchone()[0]
    in_repair = db.execute("SELECT COUNT(*) FROM devices WHERE status='REPAIR'").fetchone()[0]
    faulty    = db.execute("SELECT COUNT(*) FROM devices WHERE status='FAULTY'").fetchone()[0]
    in_service = db.execute(
        "SELECT COUNT(*) FROM devices WHERE status IN ('AVAILABLE','ISSUED')",
    ).fetchone()[0]

    issued_today    = db.execute(
        "SELECT COUNT(*) FROM transactions WHERE date=? AND status='ISSUED'", (date_param,)).fetchone()[0]
    returned_today  = db.execute(
        "SELECT COUNT(*) FROM transactions WHERE date=? AND status='RETURNED'", (date_param,)).fetchone()[0]
    missing_today   = db.execute(
        "SELECT COUNT(*) FROM transactions WHERE date=? AND status='MISSING'", (date_param,)).fetchone()[0]

    by_section = db.execute(
        "SELECT s.id as section_id, s.name, "
        "COALESCE(SUM(CASE WHEN t.status='ISSUED' THEN 1 ELSE 0 END), 0) as issued, "
        "COALESCE(SUM(CASE WHEN t.status='RETURNED' THEN 1 ELSE 0 END), 0) as returned "
        "FROM sections s LEFT JOIN transactions t ON t.section_id=s.id AND t.date=? "
        "GROUP BY s.id, s.name "
        "ORDER BY s.name", (date_param,)
    ).fetchall()

    db.close()

    td, av, ir, fy = int(total), int(available), int(in_repair), int(faulty)
    isvc = int(in_service)
    it, rt, mt = int(issued_today), int(returned_today), int(missing_today)
    tx_day = it + rt + mt
    # Issued-to-field vs registered fleet (Supervisor “utilisation” card).
    util_pct = round((it / td * 100) if td else 0, 1)
    # Of closures today (returned + missing), % returned — matches floor ops view.
    rr_denom = rt + mt
    rr_pct = round((rt / rr_denom * 100) if rr_denom else (100.0 if rt else 0.0), 1)
    fleet_ready_pct = round((isvc / td * 100) if td else 0, 1)
    missing_day_pct = round((mt / tx_day * 100) if tx_day else 0, 1)

    by_sec_out = []
    for r in by_section:
        by_sec_out.append({
            "section_id": r["section_id"],
            "name": r["name"],
            "issued": int(r["issued"] or 0),
            "returned": int(r["returned"] or 0),
        })

    return ok({
        "total_devices": td, "available": av,
        "in_repair": ir, "faulty": fy,
        "in_service_devices": isvc,
        "fleet_ready_pct": fleet_ready_pct,
        "issued_today": it, "returned_today": rt,
        "missing_today": mt,
        "transactions_day_total": tx_day,
        "utilisation_pct": util_pct,
        "return_rate_pct": rr_pct,
        "missing_share_day_pct": missing_day_pct,
        "by_section": by_sec_out,
    })


@app.route("/api/dashboard/tl", methods=["GET"])
@role_required("TEAM_LEAD")
def dashboard_tl():
    uid        = get_jwt_identity()
    claims     = get_jwt()
    section_id = claims.get("section_id")
    date_param = request.args.get("date", today())
    db = get_db()

    alloc = db.execute(
        "SELECT SUM(qty) as total FROM allocations "
        "WHERE team_lead_id=? AND date=?", (uid, date_param)
    ).fetchone()
    allocated = alloc["total"] or 0

    issued   = db.execute(
        "SELECT COUNT(*) FROM transactions WHERE section_id=? AND date=? AND status='ISSUED'",
        (section_id, date_param)).fetchone()[0]
    returned = db.execute(
        "SELECT COUNT(*) FROM transactions WHERE section_id=? AND date=? AND status='RETURNED'",
        (section_id, date_param)).fetchone()[0]
    missing  = db.execute(
        "SELECT COUNT(*) FROM transactions WHERE section_id=? AND date=? AND status='MISSING'",
        (section_id, date_param)).fetchone()[0]

    db.close()
    return ok({
        "allocated": allocated,
        "issued": issued,
        "returned": returned,
        "missing": missing,
        "free": max(0, allocated - issued)
    })


# ─────────────────────────────────────────────────────────────────────────────
# ALERTS
# ─────────────────────────────────────────────────────────────────────────────
def _alerts_scope_sql(claims):
    """TEAM_LEAD: section + global (section_id NULL). INFRA: no extra filter."""
    if claims.get("role") == "TEAM_LEAD":
        sid = claims.get("section_id") or ""
        return " AND (section_id IS NULL OR section_id=?)", [sid]
    return "", []


@app.route("/api/alerts", methods=["GET"])
@jwt_required()
def get_alerts():
    alert_type = request.args.get("type")
    resolved   = request.args.get("resolved", "0")
    claims     = get_jwt()
    db         = get_db()
    q    = "SELECT * FROM alerts WHERE resolved=?"
    params = [int(resolved)]
    if alert_type:
        q += " AND type=?"; params.append(alert_type)
    scope_sql, scope_par = _alerts_scope_sql(claims)
    q += scope_sql
    params.extend(scope_par)
    q += " ORDER BY created_at DESC"
    rows = db.execute(q, params).fetchall()
    db.close()
    return ok(rows_to_list(rows))


@app.route("/api/alerts/<alert_id>/resolve", methods=["PATCH"])
@jwt_required()
def resolve_alert(alert_id):
    claims = get_jwt()
    role   = claims.get("role")
    if role not in ("INFRA_MANAGER", "TEAM_LEAD", "ADMIN"):
        return err("Unauthorized", 403)
    db  = get_db()
    row = db.execute("SELECT * FROM alerts WHERE id=?", (alert_id,)).fetchone()
    if not row:
        db.close()
        return err("Alert not found", 404)
    if role == "TEAM_LEAD":
        rsec = row["section_id"]
        if rsec and rsec != claims.get("section_id"):
            db.close()
            return err("Not allowed for this alert", 403)
    db.execute(
        "UPDATE alerts SET resolved=1, resolved_at=? WHERE id=?",
        (now_str(), alert_id)
    )
    db.commit()
    db.close()
    return ok(message="Alert resolved")


@app.route("/api/alerts/generate", methods=["POST"])
@role_required("INFRA_MANAGER", "ADMIN")
def generate_alerts():
    """Trigger alert generation for unreturned devices past 20:00"""
    db = get_db()
    overdue = db.execute(
        "SELECT t.id, t.device_id, d.device_no, e.name as emp_name, t.section_id, t.issue_time "
        "FROM transactions t JOIN devices d ON d.id=t.device_id "
        "JOIN employees e ON e.id=t.employee_id "
        "WHERE t.date=? AND t.status='ISSUED'", (today(),)
    ).fetchall()

    created = 0
    for tx in overdue:
        exists = db.execute(
            "SELECT id FROM alerts WHERE entity_id=? AND type='CRITICAL' AND resolved=0",
            (tx["id"],)
        ).fetchone()
        if not exists:
            db.execute(
                "INSERT INTO alerts(id,type,title,message,entity_id,section_id) VALUES(?,?,?,?,?,?)",
                (str(uuid.uuid4()), "CRITICAL",
                 f"HHT {tx['device_no']} Not Returned",
                 f"Issued to {tx['emp_name']} at {tx['issue_time']}. Not yet returned.",
                 tx["id"], tx["section_id"])
            )
            db.execute("UPDATE transactions SET status='MISSING' WHERE id=?", (tx["id"],))
            created += 1

    db.commit(); db.close()
    return ok({"alerts_created": created}, f"{created} alerts generated")


@app.route("/api/alerts/summary", methods=["GET"])
@jwt_required()
def alert_summary():
    claims = get_jwt()
    db     = get_db()
    scope_sql, scope_params = _alerts_scope_sql(claims)
    base_open = "FROM alerts WHERE resolved=0" + scope_sql
    base_res  = "FROM alerts WHERE resolved=1" + scope_sql
    critical = db.execute(
        "SELECT COUNT(*) " + base_open + " AND type='CRITICAL'",
        scope_params,
    ).fetchone()[0]
    warning = db.execute(
        "SELECT COUNT(*) " + base_open + " AND type='WARNING'",
        scope_params,
    ).fetchone()[0]
    info = db.execute(
        "SELECT COUNT(*) " + base_open + " AND type='INFO'",
        scope_params,
    ).fetchone()[0]
    resolved = db.execute(
        "SELECT COUNT(*) " + base_res,
        scope_params,
    ).fetchone()[0]
    db.close()
    cu, wu, iu = int(critical), int(warning), int(info)
    return ok({
        "critical": cu,
        "warning": wu,
        "info": iu,
        "resolved": int(resolved),
        "total_unread": cu + wu + iu,
    })


# ─────────────────────────────────────────────────────────────────────────────
# ADMIN — full system management (role ADMIN only)
# ─────────────────────────────────────────────────────────────────────────────
def _pw_hash(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


@app.route("/api/admin/dashboard", methods=["GET"])
@role_required("ADMIN")
def admin_dashboard():
    db = get_db()
    u_tot = db.execute("SELECT COUNT(*) FROM users WHERE active=1").fetchone()[0]
    emp_n = db.execute("SELECT COUNT(*) FROM employees WHERE active=1").fetchone()[0]
    tl_n = db.execute(
        "SELECT COUNT(*) FROM users WHERE role='TEAM_LEAD' AND active=1",
    ).fetchone()[0]
    dev_n = db.execute(
        "SELECT COUNT(*) FROM devices WHERE active IS NULL OR active=1",
    ).fetchone()[0]
    sec_n = db.execute("SELECT COUNT(*) FROM sections WHERE active=1").fetchone()[0]
    db.close()
    return ok({
        "users_total": int(u_tot),
        "employees": int(emp_n),
        "team_leads": int(tl_n),
        "devices": int(dev_n),
        "sections": int(sec_n),
    })


@app.route("/api/admin/employees", methods=["POST"])
@role_required("ADMIN")
def admin_create_employee():
    body = request.get_json() or {}
    emp_code = (body.get("emp_code") or "").strip()
    name = (body.get("name") or "").strip()
    section_id = (body.get("section_id") or "").strip()
    if not emp_code or not name or not section_id:
        return err("emp_code, name and section_id are required")
    db = get_db()
    sec = db.execute("SELECT id FROM sections WHERE id=? AND active=1", (section_id,)).fetchone()
    if not sec:
        db.close()
        return err("Section not found", 404)
    dup = db.execute(
        "SELECT id FROM employees WHERE emp_code=? AND active=1", (emp_code,),
    ).fetchone()
    if dup:
        db.close()
        return err("Employee code already in use")
    eid = f"EMP{str(uuid.uuid4())[:8].upper()}"
    db.execute(
        "INSERT INTO employees(id,emp_code,name,section_id) VALUES(?,?,?,?)",
        (eid, emp_code, name, section_id),
    )
    db.commit()
    db.close()
    return ok({"id": eid, "emp_code": emp_code, "name": name, "section_id": section_id}, "Employee created")


@app.route("/api/admin/employees/<eid>", methods=["PATCH"])
@role_required("ADMIN")
def admin_patch_employee(eid):
    body = request.get_json() or {}
    section_id = body.get("section_id")
    name = body.get("name")
    emp_code = body.get("emp_code")
    db = get_db()
    row = db.execute("SELECT * FROM employees WHERE id=?", (eid,)).fetchone()
    if not row:
        db.close()
        return err("Employee not found", 404)
    if section_id is not None:
        sid = str(section_id).strip()
        sec = db.execute("SELECT id FROM sections WHERE id=? AND active=1", (sid,)).fetchone()
        if not sec:
            db.close()
            return err("Section not found", 404)
        db.execute("UPDATE employees SET section_id=? WHERE id=?", (sid, eid))
    if name is not None and str(name).strip():
        db.execute("UPDATE employees SET name=? WHERE id=?", (str(name).strip(), eid))
    if emp_code is not None and str(emp_code).strip():
        db.execute("UPDATE employees SET emp_code=? WHERE id=?", (str(emp_code).strip(), eid))
    db.commit()
    db.close()
    return ok(message="Employee updated")


@app.route("/api/admin/employees/<eid>", methods=["DELETE"])
@role_required("ADMIN")
def admin_delete_employee(eid):
    db = get_db()
    row = db.execute("SELECT id FROM employees WHERE id=? AND active=1", (eid,)).fetchone()
    if not row:
        db.close()
        return err("Employee not found", 404)
    open_tx = db.execute(
        "SELECT id FROM transactions WHERE employee_id=? AND status='ISSUED'", (eid,),
    ).fetchone()
    if open_tx:
        db.close()
        return err("Cannot delete: employee has an open HHT issue")
    db.execute("UPDATE employees SET active=0 WHERE id=?", (eid,))
    db.commit()
    db.close()
    return ok(message="Employee removed")


@app.route("/api/admin/team-leads", methods=["GET"])
@role_required("ADMIN")
def admin_list_tls():
    db = get_db()
    rows = db.execute(
        "SELECT u.id,u.username,u.name,u.section_id,u.active,s.name as section_name "
        "FROM users u LEFT JOIN sections s ON s.id=u.section_id "
        "WHERE u.role='TEAM_LEAD' ORDER BY u.name",
    ).fetchall()
    db.close()
    return ok(rows_to_list(rows))


@app.route("/api/admin/team-leads", methods=["POST"])
@role_required("ADMIN")
def admin_create_tl():
    body = request.get_json() or {}
    username = (body.get("username") or "").strip()
    password = (body.get("password") or "").strip()
    name = (body.get("name") or "").strip()
    employee_code = (body.get("employee_code") or "").strip() or None
    section_id = (body.get("section_id") or "").strip() or None
    if not username or not password or not name:
        return err("username, password and name are required")
    db = get_db()
    if section_id:
        sec = db.execute(
            "SELECT id FROM sections WHERE id=? AND active=1", (section_id,),
        ).fetchone()
        if not sec:
            db.close()
            return err("Section not found", 404)
    dup = db.execute(
        "SELECT id FROM users WHERE LOWER(username)=LOWER(?)", (username,),
    ).fetchone()
    if dup:
        db.close()
        return err("Username already exists")
    if employee_code:
        ec_dup = db.execute(
            "SELECT id FROM users WHERE employee_code=?",
            (employee_code,),
        ).fetchone()
        if ec_dup:
            db.close()
            return err("Employee code already in use")
    uid = f"USR{str(uuid.uuid4())[:8].upper()}"
    db.execute(
        "INSERT INTO users(id,username,password,role,name,section_id,employee_code) VALUES(?,?,?,?,?,?,?)",
        (uid, username, _pw_hash(password), "TEAM_LEAD", name, section_id, employee_code),
    )
    if section_id:
        db.execute(
            "UPDATE sections SET team_lead_id=? WHERE id=?", (uid, section_id),
        )
    db.commit()
    db.close()
    return ok(
        {
            "id": uid,
            "username": username,
            "name": name,
            "section_id": section_id,
            "employee_code": employee_code,
        },
        "Team lead created",
    )


def _tl_sync_section(db, row, sid):
    """
    Link team lead to section (sid str) or clear (sid None).
    Returns None on success, or the same tuple as err() on validation failure.
    """
    uid = row["id"]
    if sid:
        sec = db.execute(
            "SELECT id FROM sections WHERE id=? AND active=1", (sid,),
        ).fetchone()
        if not sec:
            return err("Section not found", 404)
    old_sec = row["section_id"]
    if old_sec and old_sec != sid:
        db.execute(
            "UPDATE sections SET team_lead_id=NULL WHERE id=? AND team_lead_id=?",
            (old_sec, uid),
        )
    db.execute("UPDATE users SET section_id=? WHERE id=?", (sid, uid))
    if sid:
        db.execute(
            "UPDATE sections SET team_lead_id=? WHERE id=?", (uid, sid),
        )
    return None


@app.route("/api/tl-assign-section", methods=["POST"])
@app.route("/api/assign-tl-section", methods=["POST"])
@app.route("/api/admin/tl-assign-section", methods=["POST"])
@app.route("/api/tl/assign-section", methods=["POST"])
@role_required("ADMIN")
def tl_assign_section_post():
    """POST fallback for assign/clear TL↔section when PATCH routes are unavailable."""
    body = request.get_json() or {}
    uid = (body.get("tl_id") or "").strip()
    if not uid:
        return err("tl_id is required")
    if "section_id" not in body:
        return err("section_id is required")
    raw = body["section_id"]
    sid = None if raw is None else (str(raw).strip() or None)
    db = get_db()
    row = db.execute(
        "SELECT * FROM users WHERE id=? AND role='TEAM_LEAD'", (uid,),
    ).fetchone()
    if not row:
        db.close()
        return err("Team lead not found", 404)
    bad = _tl_sync_section(db, row, sid)
    if bad is not None:
        db.close()
        return bad
    db.commit()
    db.close()
    return ok(message="Team lead updated")


@app.route("/api/admin/team-leads/<uid>", methods=["PATCH"])
@role_required("ADMIN")
def admin_patch_tl(uid):
    body = request.get_json() or {}
    name = body.get("name")
    employee_code = body.get("employee_code")
    db = get_db()
    row = db.execute(
        "SELECT * FROM users WHERE id=? AND role='TEAM_LEAD'", (uid,),
    ).fetchone()
    if not row:
        db.close()
        return err("Team lead not found", 404)
    if "section_id" in body:
        raw = body["section_id"]
        sid = None if raw is None else (str(raw).strip() or None)
        bad = _tl_sync_section(db, row, sid)
        if bad is not None:
            db.close()
            return bad
    if name is not None and str(name).strip():
        db.execute(
            "UPDATE users SET name=? WHERE id=?", (str(name).strip(), uid),
        )
    if employee_code is not None:
        ec = str(employee_code).strip() or None
        if ec:
            ec_dup = db.execute(
                "SELECT id FROM users WHERE employee_code=? AND id!=?",
                (ec, uid),
            ).fetchone()
            if ec_dup:
                db.close()
                return err("Employee code already in use")
        db.execute("UPDATE users SET employee_code=? WHERE id=?", (ec, uid))
    db.commit()
    db.close()
    return ok(message="Team lead updated")


@app.route("/api/admin/team-leads/<uid>", methods=["DELETE"])
@role_required("ADMIN")
def admin_delete_tl(uid):
    db = get_db()
    row = db.execute(
        "SELECT * FROM users WHERE id=? AND role='TEAM_LEAD'", (uid,),
    ).fetchone()
    if not row:
        db.close()
        return err("Team lead not found", 404)
    alloc = db.execute(
        f"SELECT a.id FROM allocations a WHERE a.team_lead_id=? AND {_alloc_active_sql('a')}",
        (uid,),
    ).fetchone()
    if alloc:
        db.close()
        return err("Cannot delete: team lead has active allocations")
    sid = row["section_id"]
    if sid:
        db.execute(
            "UPDATE sections SET team_lead_id=NULL WHERE id=? AND team_lead_id=?",
            (sid, uid),
        )
    db.execute("UPDATE users SET active=0 WHERE id=?", (uid,))
    db.commit()
    db.close()
    return ok(message="Team lead removed")


@app.route("/api/admin/devices", methods=["GET"])
@role_required("ADMIN")
def admin_list_devices():
    db = get_db()
    rows = db.execute(
        "SELECT d.*, "
        "e.name as holder_employee_name, u.name as holder_tl_name "
        "FROM devices d "
        "LEFT JOIN employees e ON e.id=d.holder_id AND d.holder_type='EMPLOYEE' "
        "LEFT JOIN users u ON u.id=d.holder_id AND d.holder_type='TEAM_LEAD' "
        "ORDER BY d.device_no",
    ).fetchall()
    db.close()
    return ok(rows_to_list(rows))


@app.route("/api/admin/devices", methods=["POST"])
@role_required("ADMIN")
def admin_create_device():
    body = request.get_json() or {}
    device_no = (body.get("device_no") or "").strip()
    barcode = (body.get("barcode") or "").strip()
    section_id = (body.get("section_id") or "").strip() or None
    if not device_no or not barcode:
        return err("device_no and barcode are required")
    db = get_db()
    dup = db.execute(
        "SELECT id FROM devices WHERE device_no=? OR barcode=?", (device_no, barcode),
    ).fetchone()
    if dup:
        db.close()
        return err("Device number or barcode already exists")
    if section_id:
        sec = db.execute(
            "SELECT id FROM sections WHERE id=? AND active=1", (section_id,),
        ).fetchone()
        if not sec:
            db.close()
            return err("Section not found", 404)
    did = f"DEV{str(uuid.uuid4())[:8].upper()}"
    db.execute(
        "INSERT INTO devices(id,device_no,barcode,status,section_id,active) VALUES(?,?,?,?,?,1)",
        (did, device_no, barcode, "AVAILABLE", section_id),
    )
    db.commit()
    db.close()
    return ok({"id": did, "device_no": device_no, "barcode": barcode}, "Device registered")


@app.route("/api/admin/devices/<did>", methods=["DELETE"])
@role_required("ADMIN")
def admin_delete_device(did):
    db = get_db()
    row = db.execute("SELECT * FROM devices WHERE id=?", (did,)).fetchone()
    if not row:
        db.close()
        return err("Device not found", 404)
    tx = db.execute(
        "SELECT id FROM transactions WHERE device_id=? AND status='ISSUED'", (did,),
    ).fetchone()
    if tx:
        db.close()
        return err("Cannot delete: device has an open issue transaction")
    in_alloc = db.execute(
        "SELECT ad.allocation_id FROM allocation_devices ad "
        f"JOIN allocations a ON a.id=ad.allocation_id AND {_alloc_active_sql('a')} "
        "WHERE ad.device_id=?",
        (did,),
    ).fetchone()
    if in_alloc:
        db.close()
        return err("Cannot delete: device is in an active allocation")
    db.execute("UPDATE devices SET active=0 WHERE id=?", (did,))
    db.commit()
    db.close()
    return ok(message="Device removed")


@app.route("/api/admin/devices/<did>/assign", methods=["PATCH"])
@role_required("ADMIN")
def admin_assign_device(did):
    body = request.get_json() or {}
    holder_type = body.get("holder_type")
    holder_id = body.get("holder_id")
    db = get_db()
    dev = db.execute("SELECT * FROM devices WHERE id=?", (did,)).fetchone()
    if not dev:
        db.close()
        return err("Device not found", 404)
    if dict(dev).get("active") == 0:
        db.close()
        return err("Device is inactive", 400)
    if holder_type is None or holder_type == "":
        db.execute(
            "UPDATE devices SET holder_type=NULL, holder_id=NULL WHERE id=?",
            (did,),
        )
        db.commit()
        db.close()
        return ok(message="Assignment cleared")
    if holder_type not in ("EMPLOYEE", "TEAM_LEAD"):
        db.close()
        return err("holder_type must be EMPLOYEE or TEAM_LEAD")
    hid = str(holder_id or "").strip()
    if not hid:
        db.close()
        return err("holder_id is required when assigning")
    if holder_type == "EMPLOYEE":
        emp = db.execute(
            "SELECT section_id FROM employees WHERE id=? AND active=1", (hid,),
        ).fetchone()
        if not emp:
            db.close()
            return err("Employee not found", 404)
        db.execute(
            "UPDATE devices SET holder_type=?, holder_id=?, section_id=? WHERE id=?",
            ("EMPLOYEE", hid, emp["section_id"], did),
        )
    else:
        tl = db.execute(
            "SELECT id, section_id FROM users WHERE id=? AND role='TEAM_LEAD' AND active=1",
            (hid,),
        ).fetchone()
        if not tl:
            db.close()
            return err("Team lead not found", 404)
        db.execute(
            "UPDATE devices SET holder_type=?, holder_id=?, section_id=? WHERE id=?",
            ("TEAM_LEAD", hid, tl["section_id"], did),
        )
    db.commit()
    db.close()
    return ok(message="Device assignment updated")


@app.route("/api/admin/sections", methods=["GET"])
@role_required("ADMIN")
def admin_list_sections():
    db = get_db()
    rows = db.execute(
        "SELECT s.*, u.name as tl_name FROM sections s "
        "LEFT JOIN users u ON u.id=s.team_lead_id ORDER BY s.name",
    ).fetchall()
    db.close()
    return ok(rows_to_list(rows))


@app.route("/api/admin/sections", methods=["POST"])
@role_required("ADMIN")
def admin_create_section():
    body = request.get_json() or {}
    name = (body.get("name") or "").strip()
    floor = (body.get("floor") or "").strip() or None
    slug = (body.get("slug") or "").strip() or None
    if not name:
        return err("name is required")
    sid = f"SEC{str(uuid.uuid4())[:8].upper()}"
    db = get_db()
    db.execute(
        "INSERT INTO sections(id,name,floor,slug,active) VALUES(?,?,?,?,1)",
        (sid, name, floor, slug),
    )
    db.commit()
    db.close()
    return ok({"id": sid, "name": name, "floor": floor, "slug": slug}, "Section created")


@app.route("/api/admin/sections/<sid>", methods=["PATCH"])
@role_required("ADMIN")
def admin_patch_section(sid):
    body = request.get_json() or {}
    name = body.get("name")
    floor = body.get("floor")
    slug = body.get("slug")
    team_lead_id = body.get("team_lead_id")
    db = get_db()
    row = db.execute("SELECT * FROM sections WHERE id=?", (sid,)).fetchone()
    if not row:
        db.close()
        return err("Section not found", 404)
    if name is not None and str(name).strip():
        db.execute("UPDATE sections SET name=? WHERE id=?", (str(name).strip(), sid))
    if floor is not None:
        db.execute(
            "UPDATE sections SET floor=? WHERE id=?",
            (str(floor).strip() if str(floor).strip() else None, sid),
        )
    if slug is not None:
        db.execute(
            "UPDATE sections SET slug=? WHERE id=?",
            (str(slug).strip() if str(slug).strip() else None, sid),
        )
    if team_lead_id is not None:
        tl_raw = str(team_lead_id).strip()
        if not tl_raw:
            db.execute(
                "UPDATE sections SET team_lead_id=NULL WHERE id=?", (sid,),
            )
            old_tl = row["team_lead_id"]
            if old_tl:
                db.execute(
                    "UPDATE users SET section_id=NULL WHERE id=? AND section_id=?",
                    (old_tl, sid),
                )
        else:
            tl = db.execute(
                "SELECT id FROM users WHERE id=? AND role='TEAM_LEAD' AND active=1",
                (tl_raw,),
            ).fetchone()
            if not tl:
                db.close()
                return err("Team lead not found", 404)
            old_tl = row["team_lead_id"]
            if old_tl and old_tl != tl_raw:
                db.execute(
                    "UPDATE sections SET team_lead_id=NULL WHERE id=? AND team_lead_id=?",
                    (sid, old_tl),
                )
                db.execute(
                    "UPDATE users SET section_id=NULL WHERE id=? AND section_id=?",
                    (old_tl, sid),
                )
            db.execute(
                "UPDATE sections SET team_lead_id=? WHERE id=?", (tl_raw, sid),
            )
            db.execute(
                "UPDATE users SET section_id=? WHERE id=?", (sid, tl_raw),
            )
    db.commit()
    db.close()
    return ok(message="Section updated")


@app.route("/api/admin/sections/<sid>", methods=["DELETE"])
@role_required("ADMIN")
def admin_delete_section(sid):
    db = get_db()
    row = db.execute("SELECT id FROM sections WHERE id=? AND active=1", (sid,)).fetchone()
    if not row:
        db.close()
        return err("Section not found", 404)
    ec = db.execute(
        "SELECT COUNT(*) FROM employees WHERE section_id=? AND active=1", (sid,),
    ).fetchone()[0]
    if ec > 0:
        db.close()
        return err("Cannot delete: reassign or remove employees in this section first")
    db.execute("UPDATE sections SET active=0 WHERE id=?", (sid,))
    db.execute(
        "UPDATE sections SET team_lead_id=NULL WHERE id=?", (sid,),
    )
    db.commit()
    db.close()
    return ok(message="Section removed")


# ─────────────────────────────────────────────────────────────────────────────
# ADMIN URL aliases — same handlers as /api/admin/* (some proxies block "/admin/")
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/api/metrics/admin", methods=["GET"])
@role_required("ADMIN")
def alias_admin_dashboard():
    return admin_dashboard()


@app.route("/api/tl-accounts", methods=["GET", "POST"])
@role_required("ADMIN")
def alias_tl_accounts():
    if request.method == "GET":
        return admin_list_tls()
    return admin_create_tl()


@app.route("/api/tl-accounts/<uid>", methods=["PATCH", "DELETE"])
@role_required("ADMIN")
def alias_tl_accounts_by_id(uid):
    if request.method == "PATCH":
        return admin_patch_tl(uid)
    return admin_delete_tl(uid)


@app.route("/api/device-registry", methods=["GET", "POST"])
@role_required("ADMIN")
def alias_device_registry():
    if request.method == "GET":
        return admin_list_devices()
    return admin_create_device()


@app.route("/api/device-registry/<did>", methods=["DELETE"])
@role_required("ADMIN")
def alias_device_delete(did):
    return admin_delete_device(did)


@app.route("/api/device-registry/<did>/assign", methods=["PATCH"])
@role_required("ADMIN")
def alias_device_assign(did):
    return admin_assign_device(did)


@app.route("/api/section-registry", methods=["GET", "POST"])
@role_required("ADMIN")
def alias_section_registry():
    if request.method == "GET":
        return admin_list_sections()
    return admin_create_section()


@app.route("/api/section-registry/<sid>", methods=["PATCH", "DELETE"])
@role_required("ADMIN")
def alias_section_by_id(sid):
    if request.method == "PATCH":
        return admin_patch_section(sid)
    return admin_delete_section(sid)


@app.route("/api/employee-registry", methods=["POST"])
@role_required("ADMIN")
def alias_employee_create():
    return admin_create_employee()


@app.route("/api/employee-registry/<eid>", methods=["PATCH", "DELETE"])
@role_required("ADMIN")
def alias_employee_by_id(eid):
    if request.method == "PATCH":
        return admin_patch_employee(eid)
    return admin_delete_employee(eid)


# ─────────────────────────────────────────────────────────────────────────────
# OFFLINE SYNC — batch push from Android
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/api/sync", methods=["POST"])
@jwt_required()
def offline_sync():
    """
    Android sends a list of queued operations when back online.
    Each item: { type: "ISSUE"|"RETURN"|"TL_RETURN", payload: {...} }
    """
    items   = request.get_json() or []
    results = []
    for item in items:
        op_type = item.get("type")
        payload = item.get("payload", {})
        try:
            with app.test_request_context(
                f"/api/transactions/{op_type.lower()}",
                method="POST", json=payload,
                headers={"Authorization": request.headers.get("Authorization","")}
            ):
                pass
            results.append({"type": op_type, "success": True})
        except Exception as e:
            results.append({"type": op_type, "success": False, "error": str(e)})
    return ok(results, "Sync complete")


# ─────────────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    init_db()
    print("HHT Backend listening on http://0.0.0.0:5000")
    print("  PC browser test:  http://127.0.0.1:5000/api/health")
    print("  Emulator Android: http://10.0.2.2:5000/api/health (same as API base URL)")
    app.run(host="0.0.0.0", port=5000, debug=False, threaded=True)
