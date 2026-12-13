from pydantic import BaseModel, Field

class CreatePaymentRequest(BaseModel):
    tuition_fee_id: int = Field(gt=0)
    otp: str = Field(pattern=r"^\d{6}$")
    idempotency_key: str | None = Field(default=None, max_length=100)

class CreatePaymentResponse(BaseModel):
    id: int
    order_id: str
    amount: int
    status: str
    created_at: str | None = None