"""Who may change whose account, one by one and in bulk."""

from threading import Event
from unittest.mock import patch

import pytest
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from core import email_service
from core.throttling import SharedLimit
from users import password_reset
from users.models import AuditLog, Tenant, User
from users.rbac_models import Role, UserRole

pytestmark = pytest.mark.django_db

PROFILE = "/api/users/profile/"
OLD, NEW = "old-Rower-4821", "new-Przerzutka-7395"
BELOW = ["ATHLETE", "SPONSOR", "TENANT_MODERATOR"]
ROLES = [*BELOW, "TENANT_ADMIN", "GLOBAL_OWNER"]
CHANGES = [
    {"password": NEW},
    {"email": "new@test.com"},
    {"username": "new_name"},
    {"is_active": False},
    {"bio": "x"},
]


@pytest.fixture(autouse=True)
def unused_request_limits():
    cache.clear()


@pytest.fixture
def tenant():
    return Tenant.objects.create(name="Own City", is_active=True)


def account(role, tenant=None, name="target"):
    user = User.objects.create_user(
        username=name, email=f"{name}@test.com", password=OLD, role=role
    )
    # Around save(), which takes the tenant away from a global owner.
    User.objects.filter(pk=user.pk).update(tenant=tenant)
    user.refresh_from_db()
    return user


def client_of(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


def update(actor, target, **data):
    url = reverse("user-update", kwargs={"pk": target.pk})
    return client_of(actor).patch(url, data, format="json")


def stored(user):
    return User.objects.filter(pk=user.pk).values().get()


@pytest.mark.parametrize("change", CHANGES, ids=lambda c: next(iter(c)))
@pytest.mark.parametrize("role", ROLES)
def test_tenant_admin_changes_only_accounts_below(tenant, role, change):
    admin = account("TENANT_ADMIN", tenant, "admin")
    target = account(role, tenant)
    before = stored(target)
    answer = update(admin, target, **change)
    if role in BELOW:
        assert answer.status_code == 200
        assert stored(target) != before
    else:
        assert answer.status_code == 403
        assert stored(target) == before


@pytest.mark.parametrize("change", CHANGES, ids=lambda c: next(iter(c)))
@pytest.mark.parametrize("role", ROLES)
def test_global_owner_changes_every_account(tenant, role, change):
    target = account(role, None if role == "GLOBAL_OWNER" else tenant)
    assert update(account("GLOBAL_OWNER", name="owner"), target, **change).status_code == 200


@pytest.mark.parametrize("role", ROLES)
def test_tenant_admin_does_not_reach_other_organisations(tenant, role):
    other = Tenant.objects.create(name="Other City", is_active=True)
    admin = account("TENANT_ADMIN", tenant, "admin")
    for place in (other, None):
        target = account(role, place, f"target-{place and 'other'}")
        before = stored(target)
        assert update(admin, target, password=NEW).status_code == 404
        assert stored(target) == before


@pytest.mark.parametrize("actor", BELOW)
@pytest.mark.parametrize("role", ROLES)
def test_other_roles_change_nobody(tenant, actor, role):
    target = account(role, tenant)
    before = stored(target)
    assert update(account(actor, tenant, "actor"), target, password=NEW).status_code == 403
    assert stored(target) == before


def test_tenant_admin_changes_own_account(tenant):
    admin = account("TENANT_ADMIN", tenant, "admin")
    answer = update(admin, admin, password=NEW, old_password=OLD, email="mine@test.com")
    assert answer.status_code == 200
    admin.refresh_from_db()
    assert admin.check_password(NEW)
    assert admin.email == "mine@test.com"


BULK = [
    ("users-bulk-set-status", {"is_active": False}),
    ("users-bulk-change-role", {"role": "ATHLETE"}),
]


@pytest.mark.parametrize(("view", "data"), BULK)
@pytest.mark.parametrize("role", ROLES)
def test_bulk_actions_follow_the_same_rule(tenant, role, view, data):
    admin = account("TENANT_ADMIN", tenant, "admin")
    ids = [account("ATHLETE", tenant, "rider").pk, account(role, tenant).pk]
    with (
        patch("users.bulk_tasks.bulk_action_task.delay") as task,
        patch("users.bulk_state.mark_queued"),
    ):
        answer = client_of(admin).post(reverse(view), {"user_ids": ids, **data}, format="json")
    assert answer.status_code == (202 if role in BELOW else 403)
    assert task.called == (role in BELOW)


@pytest.mark.parametrize("role", ["TENANT_ADMIN", "GLOBAL_OWNER"])
def test_own_password_in_the_account_form_needs_the_present_one(tenant, role):
    own = account(role, tenant if role == "TENANT_ADMIN" else None)
    before = stored(own)
    for wrong in ({}, {"old_password": "wrong"}, {"old_password": None}, {"old_password": [OLD]}):
        answer = update(own, own, password=NEW, bio="x", **wrong)
        assert answer.status_code == 400
        assert list(answer.json()["details"]) == ["old_password"]
        assert stored(own) == before
    assert update(own, own, password=NEW, old_password=OLD).status_code == 200
    own.refresh_from_db()
    assert own.check_password(NEW)
    # Five attempts a minute, shared with the change of the password in the profile.
    assert update(own, own, password=OLD, old_password=NEW).status_code == 429
    # Without a new password the present one is not asked for.
    assert update(own, own, bio="y").status_code == 200


@pytest.fixture
def notices():
    """Calls ``sent()``: the addresses told so far that the e-mail of an account changed."""
    with patch("users.email_change.EmailService.send_email_changed") as send:

        def sent():
            email_service._background.submit(int).result(10)  # all sent before
            return [call.args for call in send.call_args_list]

        yield sent


@pytest.mark.parametrize("way", ["patch", "put", "form"])
@pytest.mark.parametrize("role", ROLES)
def test_own_email_needs_the_present_password(tenant, notices, role, way):
    if way == "form" and role in BELOW:
        pytest.skip("no access to the account form")
    own = account(role, None if role == "GLOBAL_OWNER" else tenant)

    def change(**data):
        if way == "form":
            return update(own, own, **data)
        data = {"username": own.username, **data}
        return getattr(client_of(own), way)(PROFILE, data, format="json")

    before = stored(own)
    for wrong in ({}, {"old_password": "wrong"}, {"old_password": None}, {"old_password": [OLD]}):
        answer = change(email="new@test.com", bio="x", **wrong)
        assert answer.status_code == 400
        assert list(answer.json()["details"]) == ["old_password"]
        assert stored(own) == before
    assert notices() == []
    assert change(email="new@test.com", old_password=OLD).status_code == 200
    assert stored(own)["email"] == "new@test.com"
    assert notices() == [("target@test.com", "target")]
    # The limit is the one of changing the password.
    passwords = {"old_password": OLD, "new_password": NEW}
    answer = client_of(own).post(reverse("password-change"), passwords, format="json")
    assert answer.status_code == 429
    # The address the account has already asks for nothing.
    own.refresh_from_db()
    assert change(email="new@test.com", bio="y").status_code == 200
    assert len(notices()) == 1


@pytest.mark.parametrize(
    ("language", "words"), [("pl", "To konto nie ma jeszcze hasła"), ("en", "has no password yet")]
)
def test_an_account_without_a_password_sets_one_before_a_new_email(notices, language, words):
    own = account("ATHLETE")
    own.set_unusable_password()
    own.save()
    client = client_of(own)
    change = {"email": "new@test.com", "old_password": "x"}
    answer = client.patch(PROFILE, change, format="json", HTTP_ACCEPT_LANGUAGE=language)
    assert answer.status_code == 400
    assert words in answer.json()["details"]["old_password"][0]
    assert stored(own)["email"] == "target@test.com"

    with patch("users.password_reset.EmailService.send_password_reset") as send:
        APIClient().post(reverse("password-reset"), {"email": own.email}, format="json")
        email_service._background.submit(int).result(10)
    to, _name, token = send.call_args.args
    assert to == "target@test.com"
    data = {"token": token, "new_password": NEW}
    assert APIClient().post(reverse("password-reset-confirm"), data).status_code == 200
    own.refresh_from_db()
    change["old_password"] = NEW
    assert client_of(own).patch(PROFILE, change, format="json").status_code == 200
    assert notices() == [("target@test.com", "target")]


@pytest.mark.parametrize(
    ("language", "missing", "wrong"),
    [
        ("pl", "Podaj dotychczasowe hasło.", "To nie jest dotychczasowe hasło."),
        ("en", "Enter your current password.", "This is not your current password."),
    ],
)
def test_the_refusal_is_in_the_language_of_the_client(language, missing, wrong):
    client = client_of(account("ATHLETE"))
    for given, words in (({}, missing), ({"old_password": "x"}, wrong)):
        change = {"email": "new@test.com", **given}
        answer = client.patch(PROFILE, change, format="json", HTTP_ACCEPT_LANGUAGE=language)
        assert answer.json()["details"] == {"old_password": [words]}


@pytest.mark.parametrize("actor", ["TENANT_ADMIN", "GLOBAL_OWNER"])
def test_an_administrator_changes_the_email_of_another_account(tenant, notices, actor):
    admin = account(actor, tenant if actor == "TENANT_ADMIN" else None, "admin")
    target = account("ATHLETE", tenant)
    assert update(admin, target, email="new@test.com").status_code == 200
    assert notices() == [("target@test.com", "target")]
    assert update(admin, target, email="new@test.com", bio="x").status_code == 200
    assert len(notices()) == 1


def test_the_server_administration_sends_the_notice_too(client, notices, monkeypatch):
    monkeypatch.setattr(User, "has_perm", lambda *_args: True)
    User.objects.create_superuser("root", "root@test.com", OLD)
    target = account("ATHLETE")
    client.login(username="root", password=OLD)
    url = reverse("admin:users_user_change", args=[target.pk])
    form = client.get(url).context["adminform"].form
    data = {name: form[name].value() for name in form.fields}
    data = {name: value for name, value in data.items() if value not in (None, False, [])}
    joined = target.date_joined
    data |= {"date_joined_0": f"{joined:%Y-%m-%d}", "date_joined_1": f"{joined:%H:%M:%S}"}
    answer = client.post(url, {**data, "email": "new@test.com"})
    assert answer.status_code == 302, answer.context["errors"]
    assert stored(target)["email"] == "new@test.com"
    assert notices() == [("target@test.com", "target")]


@pytest.mark.parametrize("old", ["", "77@facebook.local"])
def test_no_notice_to_an_address_nobody_reads(tenant, notices, old):
    target = account("ATHLETE", tenant)
    User.objects.filter(pk=target.pk).update(email=old)
    owner = account("GLOBAL_OWNER", name="owner")
    assert update(owner, target, email="new@test.com").status_code == 200
    assert notices() == []


def test_the_notice_is_in_both_languages_and_does_not_name_the_new_address():
    with patch("core.email_service.EmailService.send") as send:
        email_service.EmailService.send_email_changed("old@test.com", "<b>rider")
    to, _subject, body = send.call_args.args
    assert to == "old@test.com"
    assert "został zmieniony" in body and "was changed" in body
    assert "&lt;b&gt;rider" in body and "<b>rider" not in body


def test_the_answer_does_not_wait_for_the_notice():
    release, sent = Event(), Event()

    def slowly(*_args):
        release.wait(3)
        sent.set()

    change = {"email": "new@test.com", "old_password": OLD}
    with patch("users.email_change.EmailService.send_email_changed", side_effect=slowly):
        answer = client_of(account("ATHLETE")).patch(PROFILE, change, format="json")
        assert (answer.status_code, sent.is_set()) == (200, False)
        release.set()
        email_service._background.submit(int).result(10)
    assert sent.is_set()


@pytest.mark.parametrize("empty", ["", "   ", None])
def test_empty_password_is_refused_and_nothing_changes(tenant, empty):
    target = account("ATHLETE", tenant)
    before = stored(target)
    answer = update(account("TENANT_ADMIN", tenant, "admin"), target, password=empty, bio="x")
    assert answer.status_code == 400
    assert "password" in answer.json()["details"]
    assert stored(target) == before


@pytest.mark.parametrize(("change", "changed"), [({"password": NEW}, True), ({"bio": "x"}, False)])
def test_audit_says_that_the_password_was_changed_without_it(tenant, change, changed):
    target = account("ATHLETE", tenant)
    update(account("GLOBAL_OWNER", name="owner"), target, **change)
    entry = AuditLog.objects.get(target_user=target)
    assert entry.details == {"password_changed": changed}
    assert NEW not in entry.action


def test_global_owner_never_gets_a_tenant(tenant):
    owner = User.objects.create_user(username="o", password=OLD, role="GLOBAL_OWNER", tenant=tenant)
    assert stored(owner)["tenant_id"] is None

    owner.tenant = tenant
    owner.save(update_fields=["tenant"])
    assert stored(owner)["tenant_id"] is None

    admin = account("TENANT_ADMIN", tenant)
    admin.role = "GLOBAL_OWNER"
    admin.save(update_fields=["role"])
    assert stored(admin)["tenant_id"] is None

    assert update(owner, admin, tenant_id=str(tenant.pk)).status_code == 200
    assert stored(admin)["tenant_id"] is None


def signed_in(user, **claims):
    """A client with a real token; ``claims`` are those of a session after the MFA code."""
    token = AccessToken.for_user(user)
    for name, value in claims.items():
        token[name] = value
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return client


@pytest.mark.parametrize("method", ["patch", "put"])
@pytest.mark.parametrize("role", ["TENANT_MODERATOR", "TENANT_ADMIN", "GLOBAL_OWNER"])
def test_an_operator_changes_the_profile_only_after_the_mfa_code(role, method):
    user = account(role)
    before = stored(user)
    data = {"username": "new_name", "email": "new@test.com", "bio": "x", "old_password": OLD}
    session = signed_in(user)
    assert session.get(PROFILE).status_code == 200
    assert getattr(session, method)(PROFILE, data, format="json").status_code == 401
    assert session.post(reverse("password-change"), {}, format="json").status_code == 401
    assert stored(user) == before

    verified = signed_in(user, mfa_verified=True)
    assert getattr(verified, method)(PROFILE, data, format="json").status_code == 200
    assert stored(user)["email"] == "new@test.com"


def test_a_rider_changes_the_profile_without_mfa():
    assert signed_in(account("ATHLETE")).patch(PROFILE, {"bio": "x"}).status_code == 200


REFUSED = ["taken@test.com", "TAKEN@Test.com", "77@facebook.local", "77@Facebook.LOCAL"]


@pytest.mark.parametrize("email", REFUSED)
def test_a_taken_and_a_reserved_email_get_the_same_answer(tenant, email):
    account("ATHLETE", name="taken")
    target = account("ATHLETE", tenant)
    before = stored(target)
    registration = {"username": "rider", "email": email, "password": NEW}
    answers = [
        APIClient().post(reverse("register"), registration, format="json"),
        client_of(target).patch(PROFILE, {"email": email}, format="json"),
        update(account("TENANT_ADMIN", tenant, "admin"), target, email=email),
    ]
    for answer in answers:
        assert answer.status_code == 400
        assert answer.json()["details"] == {"email": ["This e-mail address cannot be used."]}
    assert stored(target) == before
    assert not User.objects.filter(username="rider").exists()


@pytest.mark.parametrize("email", ["77@facebook.local", "twice@test.com"])
def test_an_account_keeps_the_email_it_has(tenant, email):
    target = account("ATHLETE", tenant)
    User.objects.filter(pk__in=[target.pk, account("ATHLETE", name="twin").pk]).update(email=email)
    target.refresh_from_db()
    change = {"email": email, "bio": "x"}
    assert client_of(target).patch(PROFILE, change, format="json").status_code == 200
    admin = account("TENANT_ADMIN", tenant, "admin")
    assert update(admin, target, **change).status_code == 200


def test_several_accounts_without_an_email_are_allowed():
    for name in ("first", "second"):
        data = {"username": name, "email": "", "password": NEW}
        assert APIClient().post(reverse("register"), data, format="json").status_code == 201


@pytest.mark.parametrize("email", [*REFUSED, "not-an-address"])
def test_an_invitation_has_the_same_email_rules(tenant, email):
    account("ATHLETE", name="taken")
    admin = client_of(account("TENANT_ADMIN", tenant, "admin"))
    before = User.objects.count()
    with patch("users.views.EmailService.send_invitation") as send:
        answer = admin.post(reverse("invitation"), {"email": email}, format="json")
        assert answer.status_code == 400
        assert list(answer.json()["details"]) == ["email"]
        send.assert_not_called()
        assert User.objects.count() == before
        free = admin.post(reverse("invitation"), {"email": "free@test.com"}, format="json")
        email_service._background.submit(int).result(10)  # sent before
    assert free.status_code == 201
    send.assert_called_once()


def answered_before_sending(send, client, view, data):
    """The status, and whether the answer came while the message was still being sent."""
    release, sent = Event(), Event()

    def slowly(*_args):
        release.wait(3)
        sent.set()

    with patch(send, side_effect=slowly):
        answer = client.post(reverse(view), data, format="json")
        before = not sent.is_set()
        release.set()
        email_service._background.submit(int).result(10)
    assert sent.is_set()
    return answer.status_code, before


def test_the_answer_to_an_invitation_does_not_wait_for_the_message():
    owner = client_of(account("GLOBAL_OWNER", name="owner"))
    send = "users.views.EmailService.send_invitation"
    data = {"email": "new@test.com"}
    assert answered_before_sending(send, owner, "invitation", data) == (201, True)


def test_password_reset_gives_one_answer_for_none_one_and_several_accounts():
    first, second, other = (account("ATHLETE", name=name) for name in ("first", "second", "other"))
    User.objects.filter(pk=first.pk).update(email="twice@test.com")
    User.objects.filter(pk=second.pk).update(email="Twice@Test.com")

    def ask(email):
        with patch(
            "users.password_reset.EmailService.send_password_reset", return_value=True
        ) as send:
            answer = APIClient().post(reverse("password-reset"), {"email": email}, format="json")
            email_service._background.submit(int).result(10)  # all sent before
        return (answer.status_code, answer.json()), [call.args for call in send.call_args_list]

    several, sent = ask("twice@test.com")
    assert sorted(to for to, _name, _token in sent) == ["Twice@Test.com", "twice@test.com"]
    one, to_other = ask("other@test.com")
    none, to_nobody = ask("nobody@test.com")
    assert several == one == none
    assert several[0] == 200
    assert (len(to_other), len(to_nobody)) == (1, 0)

    # Each message opens its own account.
    owners = {"twice@test.com": first, "Twice@Test.com": second}
    assert {to: name for to, name, _token in sent} == {t: u.username for t, u in owners.items()}
    for to, _name, token in sent:
        data = {"token": token, "new_password": f"{NEW}-{to}"}
        done = APIClient().post(reverse("password-reset-confirm"), data, format="json")
        assert done.status_code == 200
        owners[to].refresh_from_db()
        assert owners[to].check_password(f"{NEW}-{to}")


def test_three_reset_messages_an_hour_for_one_account_and_one_answer():
    target, other = account("ATHLETE"), account("ATHLETE", name="other")
    answers = []
    with (
        patch.object(SharedLimit, "timer", staticmethod(lambda: 1_800_000_030.0)),
        patch("users.password_reset.EmailService.send_password_reset") as send,
    ):
        for user in (*[target] * 5, other):
            data = {"email": user.email}
            answer = APIClient().post(reverse("password-reset"), data, format="json")
            answers.append((answer.status_code, answer.json()))
        email_service._background.submit(int).result(10)
    assert answers == [answers[0]] * 6
    assert answers[0][0] == 200
    sent = [call.args[0] for call in send.call_args_list]
    assert sent == [target.email] * 3 + [other.email]


def test_the_answer_does_not_wait_for_the_message():
    data = {"email": account("ATHLETE").email}
    send = "users.password_reset.EmailService.send_password_reset"
    assert answered_before_sending(send, APIClient(), "password-reset", data) == (200, True)


@pytest.mark.parametrize("wrong", [None, 5, ["target@test.com"], {}])
def test_something_else_than_text_is_refused(wrong):
    target = account("ATHLETE")
    for view, data in (
        ("password-reset", {"email": wrong}),
        ("password-reset-confirm", {"token": wrong, "new_password": NEW}),
        ("password-reset-confirm", {"token": "token", "new_password": wrong}),
        ("register", {"username": "new_name", "email": wrong, "password": NEW}),
    ):
        answer = APIClient().post(reverse(view), data, format="json")
        assert answer.status_code == 400, (view, data)
    assert client_of(target).patch(PROFILE, {"email": wrong}, format="json").status_code == 400
    owner = client_of(account("GLOBAL_OWNER", name="owner"))
    assert owner.post(reverse("invitation"), {"email": wrong}, format="json").status_code == 400


def test_invitation_to_a_very_long_address_makes_a_name_that_fits():
    owner = client_of(account("GLOBAL_OWNER", name="owner"))
    names = []
    with patch("users.views.EmailService.send_invitation", return_value=True):
        for domain in ("a.example", "b.example"):
            data = {"email": f"{'x' * 200}@{domain}"}
            answer = owner.post(reverse("invitation"), data, format="json")
            assert answer.status_code == 201
            names.append(answer.json()["username"])
    assert names == ["x" * 140, "x" * 140 + "1"]
    # SQLite would keep a text that PostgreSQL refuses.
    assert all(len(entry.action) <= 255 for entry in AuditLog.objects.all())


@pytest.mark.parametrize("by_owner", [False, True])
def test_a_password_changed_meanwhile_stays(tenant, by_owner):
    target = account("ATHLETE", tenant)
    client = client_of(account("GLOBAL_OWNER", name="owner") if by_owner else target)
    url = reverse("user-update", kwargs={"pk": target.pk}) if by_owner else PROFILE
    save = User.save

    def save_after_another_request(user, *args, **kwargs):
        other = User.objects.get(pk=target.pk)
        other.set_password(NEW)
        other.is_active = False
        save(other)
        return save(user, *args, **kwargs)

    with patch.object(User, "save", save_after_another_request):
        assert client.patch(url, {"bio": "x"}, format="json").status_code == 200
    target.refresh_from_db()
    assert target.check_password(NEW)
    assert (target.bio, target.is_active) == ("x", False)


def test_a_reset_saves_only_the_password(tenant):
    target = account("ATHLETE", tenant)
    data = {"token": password_reset.new_token(target), "new_password": NEW}
    save = User.save

    def save_after_another_request(user, *args, **kwargs):
        User.objects.filter(pk=target.pk).update(bio="meanwhile", is_active=False)
        return save(user, *args, **kwargs)

    with patch.object(User, "save", save_after_another_request):
        answer = APIClient().post(reverse("password-reset-confirm"), data, format="json")
    assert answer.status_code == 200
    target.refresh_from_db()
    assert target.check_password(NEW)
    assert (target.bio, target.is_active) == ("meanwhile", False)


def role(slug):
    return Role.objects.get_or_create(slug=slug, defaults={"name": slug})[0]


def change_assignment(actor, assignment, **data):
    url = f"/api/users/rbac/user-roles/{assignment.pk}/"
    return client_of(actor).patch(url, data, format="json")


@pytest.mark.parametrize(
    ("old_role", "new_role", "old_account", "new_account", "status"),
    [
        ("athlete", "sponsor", "ATHLETE", "ATHLETE", 200),
        ("athlete", "sponsor", "ATHLETE", "TENANT_MODERATOR", 200),
        ("tenant_admin", "athlete", "ATHLETE", "ATHLETE", 400),
        ("athlete", "tenant_admin", "ATHLETE", "ATHLETE", 400),
        ("athlete", "sponsor", "TENANT_ADMIN", "ATHLETE", 400),
        ("athlete", "sponsor", "ATHLETE", "TENANT_ADMIN", 400),
        ("athlete", "sponsor", "ATHLETE", "GLOBAL_OWNER", 400),
    ],
)
def test_changing_an_assignment_checks_both_roles_and_both_accounts(
    tenant, old_role, new_role, old_account, new_account, status
):
    admin = account("TENANT_ADMIN", tenant, "admin")
    old, new = account(old_account, tenant, "old"), account(new_account, tenant, "new")
    assignment = UserRole.objects.create(user=old, role=role(old_role), tenant=tenant)
    answer = change_assignment(admin, assignment, role_id=role(new_role).pk, user_id=new.pk)
    assert answer.status_code == status
    assignment.refresh_from_db()
    expected = (new, new_role) if status == 200 else (old, old_role)
    assert (assignment.user, assignment.role.slug) == expected


@pytest.mark.parametrize("target_role", ROLES)
def test_giving_and_taking_a_role_checks_the_account(tenant, target_role):
    admin = client_of(account("TENANT_ADMIN", tenant, "admin"))
    target = account(target_role, tenant)
    url = "/api/users/rbac/user-roles/"
    allowed = target_role in BELOW
    data = {"user_id": target.pk, "role_id": role("sponsor").pk}
    assert admin.post(url, data, format="json").status_code == (201 if allowed else 400)
    given = UserRole.objects.filter(user=target)
    assert given.count() == (1 if allowed else 0)

    for take in (
        lambda pk: admin.delete(f"{url}{pk}/"),
        lambda pk: admin.post(f"{url}{pk}/revoke/"),
    ):
        given.delete()
        pk = UserRole.objects.create(user=target, role=role("sponsor"), tenant=tenant).pk
        assert (take(pk).status_code < 300) == allowed
        assert given.count() == (0 if allowed else 1)


def test_a_global_owner_changes_every_assignment(tenant):
    target = account("TENANT_ADMIN", tenant)
    assignment = UserRole.objects.create(user=target, role=role("tenant_admin"), tenant=tenant)
    owner = account("GLOBAL_OWNER", name="owner")
    assert change_assignment(owner, assignment, role_id=role("athlete").pk).status_code == 200
