"""Questionnaires router — for planogram check questionnaires."""
import uuid
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from db import db
from auth_deps import get_current_user, require_roles
from models import Questionnaire, QuestionnaireCreate, QuestionnaireUpdate

router = APIRouter()


def _ensure_question_ids(questions: list) -> list:
    """Make sure every question has a stable id."""
    out = []
    for q in questions or []:
        d = q.dict() if hasattr(q, "dict") else dict(q)
        if not d.get("id"):
            d["id"] = str(uuid.uuid4())
        out.append(d)
    return out


@router.get("/questionnaires", response_model=List[Questionnaire])
async def list_questionnaires(user: dict = Depends(get_current_user)):
    return await db.questionnaires.find({}, {"_id": 0}).to_list(500)


@router.get("/questionnaires/{questionnaire_id}", response_model=Questionnaire)
async def get_questionnaire(questionnaire_id: str, user: dict = Depends(get_current_user)):
    q = await db.questionnaires.find_one({"id": questionnaire_id}, {"_id": 0})
    if not q:
        raise HTTPException(status_code=404, detail="Questionnaire not found")
    return q


@router.post("/questionnaires", response_model=Questionnaire)
async def create_questionnaire(
    body: QuestionnaireCreate,
    user: dict = Depends(require_roles("admin", "manager")),
):
    if not body.questions:
        raise HTTPException(status_code=400, detail="At least one question is required")
    q = Questionnaire(
        name=body.name.strip(),
        description=(body.description or "").strip() or None,
        questions=body.questions,
        created_by=user["id"],
    )
    doc = q.dict()
    doc["questions"] = _ensure_question_ids(body.questions)
    await db.questionnaires.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.put("/questionnaires/{questionnaire_id}", response_model=Questionnaire)
async def update_questionnaire(
    questionnaire_id: str,
    body: QuestionnaireUpdate,
    user: dict = Depends(require_roles("admin", "manager")),
):
    update: dict = {}
    if body.name is not None:
        update["name"] = body.name.strip()
    if body.description is not None:
        update["description"] = body.description.strip() or None
    if body.questions is not None:
        if not body.questions:
            raise HTTPException(status_code=400, detail="At least one question is required")
        update["questions"] = _ensure_question_ids(body.questions)
    if not update:
        raise HTTPException(status_code=400, detail="Nothing to update")
    result = await db.questionnaires.update_one({"id": questionnaire_id}, {"$set": update})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Questionnaire not found")
    doc = await db.questionnaires.find_one({"id": questionnaire_id}, {"_id": 0})
    return doc


@router.delete("/questionnaires/{questionnaire_id}")
async def delete_questionnaire(
    questionnaire_id: str,
    user: dict = Depends(require_roles("admin", "manager")),
):
    result = await db.questionnaires.delete_one({"id": questionnaire_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Questionnaire not found")
    await db.outlets.update_many({}, {"$pull": {"questionnaire_ids": questionnaire_id}})
    return {"ok": True}
