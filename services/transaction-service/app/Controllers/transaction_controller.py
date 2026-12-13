from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from config.db import get_db
from Helpers.response_helper import send_success_response
from Repositories.transaction_repository import TransactionRepository
from Security.auth_dependency import get_current_user

router = APIRouter(tags=["Transactions"])


@router.get("/transactions/me")
@router.get("/api/transactions/me")
def get_my_transactions(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    transactions = TransactionRepository(db).find_by_user_id(str(current_user.id))
    data = [
        {
            "id": transaction.payment_id,
            "transaction_id": transaction.id,
            "payment_id": transaction.payment_id,
            "order_id": transaction.order_id,
            "amount": transaction.amount,
            "balance_after": transaction.balance_after,
            "status": transaction.status,
            "description": transaction.description,
            "created_at": transaction.created_at.isoformat(),
        }
        for transaction in transactions
    ]
    return send_success_response(data=data, msg="Transactions retrieved successfully")
