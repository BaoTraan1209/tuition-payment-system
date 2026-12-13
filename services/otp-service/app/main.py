from fastapi import FastAPI

from Controllers.payment_otp_controller import (
    internal_router,
    router as otp_router,
)

app = FastAPI(title="iBanking OTP Service")
app.include_router(otp_router)
app.include_router(internal_router)


@app.get("/health", tags=["Health"])
def health_check():
    return {"success": True, "service": "otp"}
