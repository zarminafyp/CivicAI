"""FastAPI dependencies for JWT authentication and role-based access control."""

from collections.abc import Callable

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import ForbiddenException, UnauthorizedException
from app.core.security import decode_access_token
from app.models.enums import UserRole
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Validate the Bearer JWT token and return the active authenticated User."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedException("Missing or invalid authorization header.")

    payload = decode_access_token(credentials.credentials)

    raw_sub = payload.get("sub")
    try:
        user_id = int(raw_sub)
    except (TypeError, ValueError) as exc:
        raise UnauthorizedException("Invalid authentication token subject.") from exc

    user = db.scalar(select(User).where(User.id == user_id))
    if user is None:
        raise UnauthorizedException("Authenticated user no longer exists.")

    if not user.is_active:
        raise ForbiddenException("This user account has been deactivated.")

    return user


def require_roles(*allowed_roles: UserRole) -> Callable[[User], User]:
    """Build a dependency enforcing that the authenticated user has one of allowed_roles."""

    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise ForbiddenException("You do not have permission to access this resource.")
        return current_user

    return role_checker
