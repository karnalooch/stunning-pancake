from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import AuditLog, Tenant, User


class EmailRulesMixin:
    """A new e-mail belongs to no other account, however its letters are written.

    One answer for every refused address, so it does not tell why. An account keeps
    the address it already has.
    """

    # Addresses made by the server for accounts that sign in with Facebook.
    RESERVED_DOMAIN = "facebook.local"

    def validate_email(self, value):
        current = self.instance.email if isinstance(self.instance, User) else ""
        if not value or value.lower() == current.lower():
            return value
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


class UserSerializer(EmailRulesMixin, serializers.ModelSerializer):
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


class RegisterSerializer(EmailRulesMixin, serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    username = serializers.CharField(min_length=3, max_length=150)

    class Meta:
        model = User
        # Registration is tenant-neutral. Tenant membership is selected only
        # after authentication through the guarded onboarding/profile path.
        fields = ("username", "email", "password")

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("Username already taken.")
        return value

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data["username"],
            email=validated_data.get("email", ""),
            password=validated_data.pop("password"),
            role="ATHLETE",
        )
        return user


class InvitationEmailSerializer(EmailRulesMixin, serializers.Serializer):
    email = serializers.EmailField(max_length=254)


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True, required=True)
    new_password = serializers.CharField(write_only=True, required=True, min_length=8)

    def validate_new_password(self, value):
        if value.isdigit():
            raise serializers.ValidationError("Password cannot be entirely numeric.")
        if len(value) < 8:
            raise serializers.ValidationError("Password must be at least 8 characters.")
        return value


class UserAdminUpdateSerializer(EmailRulesMixin, serializers.ModelSerializer):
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
            try:
                validate_password(password, user)
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"password": exc.messages}) from exc
        return attrs

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        if password:
            instance.set_password(password)
        return super().update(instance, validated_data)
