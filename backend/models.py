"""All Pydantic models for the FMCG Sales API."""
import uuid
from datetime import datetime, timezone
from typing import List, Optional
from pydantic import BaseModel, Field, EmailStr


# ============ AUTH ============
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: str = "sales_rep"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: str
    manager_id: Optional[str] = None


class AuthResponse(BaseModel):
    token: str
    user: UserOut


# ============ PRODUCTS ============
class Product(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    sku: str
    name: str
    category: str
    price: float
    stock: int
    image_url: Optional[str] = None
    description: Optional[str] = None
    catalog_ids: List[str] = []


class ProductCreate(BaseModel):
    sku: str
    name: str
    category: str
    price: float
    stock: int
    image_url: Optional[str] = None
    description: Optional[str] = None
    catalog_ids: List[str] = []


# ============ CATALOGS ============
class Catalog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    channel: str
    description: Optional[str] = None


class CatalogCreate(BaseModel):
    name: str
    channel: str
    description: Optional[str] = None


class AssignProductsRequest(BaseModel):
    product_ids: List[str]


class AssignCatalogsRequest(BaseModel):
    catalog_ids: List[str]


class AssignPlanogramsRequest(BaseModel):
    planogram_ids: List[str]


class AssignQuestionnairesRequest(BaseModel):
    questionnaire_ids: List[str]


# ============ OUTLETS ============
class Outlet(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    owner_name: str
    phone: str
    address: str
    latitude: float
    longitude: float
    channel: str = "general_trade"
    catalog_ids: List[str] = []
    company_id: Optional[str] = None
    planogram_ids: List[str] = []
    questionnaire_ids: List[str] = []


class OutletCreate(BaseModel):
    name: str
    owner_name: str
    phone: str
    address: str
    latitude: float
    longitude: float
    channel: str = "general_trade"
    catalog_ids: List[str] = []
    company_id: Optional[str] = None
    planogram_ids: List[str] = []
    questionnaire_ids: List[str] = []


# ============ COMPANIES ============
class Company(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    owner_name: str
    contact_phone: str
    headquarters: str
    logo_url: Optional[str] = None


class CompanyCreate(BaseModel):
    name: str
    owner_name: str
    contact_phone: str
    headquarters: str
    logo_url: Optional[str] = None


# ============ ORDERS ============
class OrderItem(BaseModel):
    product_id: str
    product_name: str
    quantity: int
    price: float


class Order(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    outlet_id: str
    outlet_name: str
    sales_rep_id: str
    sales_rep_name: str
    items: List[OrderItem]
    total: float
    status: str = "pending"
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class OrderCreate(BaseModel):
    outlet_id: str
    items: List[OrderItem]


# ============ VISITS ============
class Visit(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    outlet_id: str
    outlet_name: str
    sales_rep_id: str
    sales_rep_name: str
    latitude: float
    longitude: float
    notes: Optional[str] = None
    checked_in_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class VisitCreate(BaseModel):
    outlet_id: str
    latitude: float
    longitude: float
    notes: Optional[str] = None


# ============ ATTENDANCE ============
class Attendance(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str
    type: str
    latitude: float
    longitude: float
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class AttendanceCreate(BaseModel):
    type: str
    latitude: float
    longitude: float


# ============ PLANOGRAMS ============
class Planogram(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    category: str
    image_url: str
    description: Optional[str] = None


class PlanogramCreate(BaseModel):
    name: str
    category: str
    image_url: str
    description: Optional[str] = None


class PlanogramCheck(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    outlet_id: str
    outlet_name: str
    sales_rep_id: str
    sales_rep_name: str
    score: str
    notes: Optional[str] = None
    planogram_id: Optional[str] = None
    planogram_name: Optional[str] = None
    photo_base64: Optional[str] = None
    questionnaire_id: Optional[str] = None
    questionnaire_name: Optional[str] = None
    answers: List["QuestionnaireAnswer"] = []
    checked_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class QuestionnaireAnswer(BaseModel):
    question_id: str
    question_text: str
    answer: str


class PlanogramCheckCreate(BaseModel):
    outlet_id: str
    score: str
    notes: Optional[str] = None
    planogram_id: Optional[str] = None
    photo_base64: Optional[str] = None
    questionnaire_id: Optional[str] = None
    answers: List[QuestionnaireAnswer] = []


# ============ QUESTIONNAIRES ============
class QuestionnaireQuestion(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    text: str
    type: str = "text"  # "text" | "yes_no" | "number" | "scale"
    required: bool = True


class Questionnaire(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    description: Optional[str] = None
    questions: List[QuestionnaireQuestion] = []
    created_by: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class QuestionnaireCreate(BaseModel):
    name: str
    description: Optional[str] = None
    questions: List[QuestionnaireQuestion] = []


class QuestionnaireUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    questions: Optional[List[QuestionnaireQuestion]] = None


PlanogramCheck.model_rebuild()


# ============ BEAT PLAN ============
class BeatPlan(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    sales_rep_id: str
    date: str
    outlet_ids: List[str]


class BeatPlanCreate(BaseModel):
    sales_rep_id: str
    date: str
    outlet_ids: List[str]
