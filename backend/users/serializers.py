from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import AuditLog, Tenant, User


def check_password_rules(password, user, field):
    """The same rules wherever a password is set; passwords set earlier keep working."""
    try:
        validate_password(password, user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError({field: exc.messages}) from exc


class SaveSentFieldsMixin:
    """Saves only what was sent, so a change made by another request meanwhile stays."""

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save(update_fields=list(validated_data))
        return instance


class UniqueIdentityMixin:
    """A new name or e-mail must differ from others by more than upper and lower case.

    Accounts that already differ only by case stay as they are: sending back an
    unchanged name or e-mail is accepted.
    """

    # Addresses made by the server for accounts that sign in with Facebook.
    RESERVED_DOMAIN = "facebook.local"

    def _is_new(self, field, value):
        current = getattr(self.instance, field, "") if isinstance(self.instance, User) else ""
        return bool(value) and value.lower() != current.lower()

    def validate_username(self, value):
        if self._is_new("username", value) and User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("Username already taken.")
        return value

    def validate_email(self, value):
        """One answer for every refused address, so it does not tell why."""
        if self._is_new("email", value):
            reserved = value.lower().rpartition("@")[2] == self.RESERVED_DOMAIN
            if reserved or User.objects.filter(email__iexact=value).exists():
                raise serializers.ValidationError("This e-mail address cannot be used.")
        return value


class TenantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tenant
        fields = ("id", "name", "primary_color", "secondary_color", "is_active")


class AuditLogSerializer(serializers.ModelSerializer):
    """List/detail serializer with immutable identity fallback after user deletion."""

    impersonator_username = serializers.SerializerMethodField()
    target_user_username = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = (
            "id",
            "timestamp",
            "action",
            "status_code",
            "ip_address",
            "tenant_id",
            "details",
            "impersonator",
            "target_user",
            "impersonator_id_snapshot",
            "target_user_id_snapshot",
            "impersonator_username",
            "target_user_username",
        )
        read_only_fields = (
            "impersonator_id_snapshot",
            "target_user_id_snapshot",
        )

    def get_impersonator_username(self, obj: AuditLog) -> str | None:
        if obj.impersonator_id and obj.impersonator:
            return obj.impersonator.username
        return obj.impersonator_username_snapshot

    def get_target_user_username(self, obj: AuditLog) -> str | None:
        if obj.target_user_id and obj.target_user:
            return obj.target_user.username
        return obj.target_user_username_snapshot


class UserSerializer(UniqueIdentityMixin, SaveSentFieldsMixin, serializers.ModelSerializer):
    tenant_id = serializers.PrimaryKeyRelatedField(
        source="tenant",
        queryset=Tenant.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    tenant_name = serializers.CharField(source="tenant.name", read_only=True, default="")
    tenant_flags = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "role",
            "tenant_id",
            "tenant_name",
            "tenant_flags",
            "avatar",
            "bio",
            "is_active",
        )
        read_only_fields = ("id", "role")

    def get_tenant_flags(self, obj: User) -> dict:
        tenant = getattr(obj, "tenant", None)
        if not tenant:
            return {"has_heatmap_analytics": False}
        return {"has_heatmap_analytics": bool(tenant.has_heatmap_analytics)}


class RegisterSerializer(UniqueIdentityMixin, serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    username = serializers.CharField(min_length=3, max_length=150)

    class Meta:
        model = User
        # Registration is tenant-neutral. Tenant membership is selected only
        # after authentication through the guarded onboarding/profile path.
        fields = ("username", "email", "password")

    def validate(self, attrs):
        user = User(username=attrs["username"], email=attrs.get("email", ""))
        check_password_rules(attrs["password"], user, "password")
        return attrs

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data["username"],
            email=validated_data.get("email", ""),
            password=validated_data.pop("password"),
            role="ATHLETE",
        )
        return user


class InvitationEmailSerializer(UniqueIdentityMixin, serializers.Serializer):
    email = serializers.EmailField(max_length=254)


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True, required=True)
    new_password = serializers.CharField(write_only=True, required=True, min_length=8)

    def validate_new_password(self, value):
        if value.isdigit():
            raise serializers.ValidationError("Password cannot be entirely numeric.")
        return value

    def validate(self, attrs):
        check_password_rules(attrs["new_password"], self.context["request"].user, "new_password")
        return attrs


class UserAdminUpdateSerializer(
    UniqueIdentityMixin, SaveSentFieldsMixin, serializers.ModelSerializer
):
    password = serializers.CharField(write_only=True, required=False, min_length=8)
    tenant_id = serializers.PrimaryKeyRelatedField(
        source="tenant",
        queryset=Tenant.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "role",
            "tenant_id",
            "is_active",
            "avatar",
            "bio",
            "password",
        )

    def validate(self, attrs):
        password = attrs.get("password")
        if password:
            # Similarity is checked against the name and e-mail after this update.
            user = User(
                username=attrs.get("username", self.instance.username),
                email=attrs.get("email", self.instance.email),
                first_name=self.instance.first_name,
                last_name=self.instance.last_name,
            )
            check_password_rules(password, user, "password")
        return attrs

    def update(self, instance, validated_data):
        password = validated_data.get("password")
        if password:
            instance.set_password(password)
            validated_data = {**validated_data, "password": instance.password}
        return super().update(instance, validated_data)
