from enum import Enum

class PaymentEventEnum(str, Enum):
    CREATED = "CREATED"
    PROCESSING = "PROCESSING"
    PAYMENT_SUCCESS = "PAYMENT_SUCCESS"
    PAYMENT_FAILED = "PAYMENT_FAILED"
