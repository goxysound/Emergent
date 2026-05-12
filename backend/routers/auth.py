"""Auth router — /auth/register, /auth/login, /auth/me."""
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Depends
from db import db
from auth_deps import hash_password, verify_password, create_access_token, get_current_user
from models import RegisterRequest, LoginRequest, AuthResponse, UserOut

router = APIRouter()


@router.post("/auth/register", response_model=AuthResponse)
async def register(req: RegisterRequest):
    email = req.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    if req.role not in ["sales_rep", "manager", "admin"]:
        raise HTTPException(status_code=400, detail="Invalid role")
    user_id = str(uuid.uuid4())
    await db.users.insert_one({
        "id": user_id, "email": email, "name": req.name, "role": req.role,
        "password_hash": hash_password(req.password), "manager_id": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    token = create_access_token(user_id, email, req.role)
    return {"token": token, "user": {"id": user_id, "email": email, "name": req.name, "role": req.role, "manager_id": None}}


@router.post("/auth/login", response_model=AuthResponse)
async def login(req: LoginRequest):
    email = req.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_access_token(user["id"], user["email"], user["role"])
    return {"token": token, "user": {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"], "manager_id": user.get("manager_id")}}


@router.get("/auth/me", response_model=UserOut)
async def me(user: dict = Depends(get_current_user)):
    return {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"], "manager_id": user.get("manager_id")}
