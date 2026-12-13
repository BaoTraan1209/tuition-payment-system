from enum import Enum

class TuitionFeeStatusEnum(str, Enum):
    UNPAID = "UNPAID"
    PROCESSING = "PROCESSING"
    PAID = "PAID"
    OVERDUE = "OVERDUE"