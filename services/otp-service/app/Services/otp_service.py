import hashlib
import hmac
import os
import secrets

from Helpers.internal_service_client import notify_otp
from Helpers.redis_helper import redis_client


class OTPService:
    def __init__(self):
        self.otp_expire = int(os.getenv("PAYMENT_OTP_EXPIRE", 300))
        self.max_attempts = int(os.getenv("PAYMENT_OTP_MAX_ATTEMPTS", 3))
        self.resend_cooldown = int(os.getenv("PAYMENT_OTP_RESEND_COOLDOWN", 60))

    def get_otp_key(self, user_id: str, tuition_fee_id: int) -> str:
        return f"payment:otp:{user_id}:{tuition_fee_id}"

    def get_cooldown_key(self, user_id: str, tuition_fee_id: int) -> str:
        return f"payment:otp:cooldown:{user_id}:{tuition_fee_id}"

    def send_otp(self, user_id: str, tuition_fee_id: int) -> dict:
        key = self.get_otp_key(user_id, tuition_fee_id)
        cooldown_key = self.get_cooldown_key(user_id, tuition_fee_id)
        cooldown = redis_client.set(
            cooldown_key,
            "1",
            ex=self.resend_cooldown,
            nx=True,
        )
        if not cooldown:
            raise ValueError("Please wait before requesting another OTP")

        try:
            otp = f"{secrets.randbelow(900000) + 100000}"
            redis_client.hset(
                key,
                mapping={
                    "otp_hash": hashlib.sha256(otp.encode()).hexdigest(),
                    "verified": "false",
                    "attempts": 0,
                },
            )
            redis_client.expire(key, self.otp_expire)
            notify_otp(user_id, otp, self.otp_expire)
            return {
                "expires_in": self.otp_expire,
                "msg": "OTP sent successfully",
            }
        except Exception:
            redis_client.delete(key)
            redis_client.delete(cooldown_key)
            raise

    def verify_otp(self, user_id: str, tuition_fee_id: int, otp: str) -> dict:
        key = self.get_otp_key(user_id, tuition_fee_id)
        otp_data = redis_client.hgetall(key)
        if not otp_data:
            raise ValueError("OTP not found or expired")
        if otp_data.get("verified") == "true":
            raise ValueError("OTP has already been verified")

        attempts = int(otp_data.get("attempts", 0))
        if attempts >= self.max_attempts:
            redis_client.delete(key)
            raise ValueError("Maximum OTP attempts exceeded")

        otp_hash = hashlib.sha256(otp.encode()).hexdigest()
        if not hmac.compare_digest(otp_hash, otp_data.get("otp_hash", "")):
            attempts += 1
            if attempts >= self.max_attempts:
                redis_client.delete(key)
                raise ValueError("Maximum OTP attempts exceeded")
            redis_client.hset(key, "attempts", attempts)
            raise ValueError("Invalid OTP")

        redis_client.hset(key, "verified", "true")
        return {"verified": True, "msg": "OTP verified successfully"}

    def consume_otp(
        self,
        user_id: str,
        tuition_fee_id: int,
        otp: str,
        order_id: str,
    ) -> bool:
        key = self.get_otp_key(user_id, tuition_fee_id)
        consumed_key = f"payment:otp:consumed:{order_id}"
        identity = f"{user_id}:{tuition_fee_id}"
        otp_hash = hashlib.sha256(otp.encode()).hexdigest()
        script = """
            local consumed_identity = redis.call('GET', KEYS[2])
            if consumed_identity then
                if consumed_identity == ARGV[3] then
                    return 1
                end
                return -3
            end

            local stored_hash = redis.call('HGET', KEYS[1], 'otp_hash')
            if not stored_hash then
                return -1
            end

            local attempts = tonumber(redis.call('HGET', KEYS[1], 'attempts') or '0')
            local max_attempts = tonumber(ARGV[2])
            if attempts >= max_attempts then
                redis.call('DEL', KEYS[1])
                return -2
            end

            if stored_hash == ARGV[1] then
                redis.call('DEL', KEYS[1])
                redis.call('SET', KEYS[2], ARGV[3], 'EX', ARGV[4])
                return 1
            end

            attempts = attempts + 1
            if attempts >= max_attempts then
                redis.call('DEL', KEYS[1])
                return -2
            end
            redis.call('HSET', KEYS[1], 'attempts', attempts)
            return 0
        """
        result = redis_client.eval(
            script,
            2,
            key,
            consumed_key,
            otp_hash,
            self.max_attempts,
            identity,
            604800,
        )
        if result == 1:
            return True
        if result == -1:
            raise ValueError("OTP not found or expired")
        if result == -2:
            raise ValueError("Maximum OTP attempts exceeded")
        if result == -3:
            raise ValueError("Payment order has already consumed another OTP")
        raise ValueError("Invalid OTP")
