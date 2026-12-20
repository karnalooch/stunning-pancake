from allauth.account.auth_backends import AuthenticationBackend

from .models import User


class AnyCaseEmailBackend(AuthenticationBackend):
    """Signs in by e-mail whatever the case of letters.

    allauth looks for the typed address in lower case only, so an account whose
    stored e-mail has a capital letter was not found.
    """

    def _authenticate_by_email(self, email, password):
        for user in User.objects.filter(email__iexact=email).order_by("id"):
            if self._check_password(user, password):
                return user
        return None
