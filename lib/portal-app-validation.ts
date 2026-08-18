const ALLOWED_PROVIDERS = ["google", "facebook", "line"] as const;

type AllowedProvider = (typeof ALLOWED_PROVIDERS)[number];

type PortalAppInput = {
  appName?: unknown;
  description?: unknown;
  callbackUrl?: unknown;
  defaultReturnTo?: unknown;
  allowedProviders?: unknown;
  isActive?: unknown;
};

export type ValidatedPortalAppInput = {
  appName: string;
  description: string | null;
  callbackUrl: string;
  defaultReturnTo: string | null;
  allowedProviders: AllowedProvider[];
  isActive: boolean;
};

export type ValidationResult =
  | {
      ok: true;
      data: ValidatedPortalAppInput;
    }
  | {
      ok: false;
      message: string;
    };

export function normalizeString(value: unknown) {
  if (typeof value !== "string") return "";
  return value.trim();
}

export function validateCallbackUrl(value: unknown) {
  const raw = normalizeString(value);

  if (!raw) {
    return {
      ok: false as const,
      message: "Callback URL is required",
    };
  }

  try {
    const url = new URL(raw);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return {
        ok: false as const,
        message: "Callback URL must use http or https",
      };
    }

    return {
      ok: true as const,
      value: raw,
    };
  } catch {
    return {
      ok: false as const,
      message: "Callback URL must be a valid URL",
    };
  }
}

export function normalizeDefaultReturnTo(value: unknown) {
  const raw = normalizeString(value);

  /**
   * ไม่กรอกได้
   * ถ้าไม่กรอก ระบบจะใช้ "/" หรือ default ของ client app เองภายหลัง
   */
  if (!raw) {
    return {
      ok: true as const,
      value: null,
    };
  }

  /**
   * ไม่ให้เป็น full URL
   * เพราะ defaultReturnTo ควรเป็น path ภายในเว็บลูกเท่านั้น
   */
  if (
    raw.startsWith("http://") ||
    raw.startsWith("https://") ||
    raw.startsWith("//") ||
    raw.includes("\\") ||
    raw.includes("\n") ||
    raw.includes("\r")
  ) {
    return {
      ok: false as const,
      message:
        "Default Return To must be a relative path, for example /landing",
    };
  }

  /**
   * user กรอก landing
   * ระบบเก็บเป็น /landing
   */
  return {
    ok: true as const,
    value: raw.startsWith("/") ? raw : `/${raw}`,
  };
}

export function normalizeAllowedProviders(value: unknown) {
  if (!Array.isArray(value)) {
    return {
      ok: false as const,
      message: "Allowed providers must be an array",
    };
  }

  const providers = value
    .map((item) => String(item).toLowerCase().trim())
    .filter((item): item is AllowedProvider =>
      ALLOWED_PROVIDERS.includes(item as AllowedProvider),
    );

  const uniqueProviders = Array.from(new Set(providers));

  if (uniqueProviders.length === 0) {
    return {
      ok: false as const,
      message: "Please select at least one provider",
    };
  }

  return {
    ok: true as const,
    value: uniqueProviders,
  };
}

export function validatePortalAppInput(
  input: PortalAppInput,
): ValidationResult {
  const appName = normalizeString(input.appName);

  if (!appName) {
    return {
      ok: false,
      message: "App name is required",
    };
  }

  const callbackUrlResult = validateCallbackUrl(input.callbackUrl);

  if (!callbackUrlResult.ok) {
    return {
      ok: false,
      message: callbackUrlResult.message,
    };
  }

  const defaultReturnToResult = normalizeDefaultReturnTo(input.defaultReturnTo);

  if (!defaultReturnToResult.ok) {
    return {
      ok: false,
      message: defaultReturnToResult.message,
    };
  }

  const allowedProvidersResult = normalizeAllowedProviders(
    input.allowedProviders,
  );

  if (!allowedProvidersResult.ok) {
    return {
      ok: false,
      message: allowedProvidersResult.message,
    };
  }

  const description = normalizeString(input.description);

  return {
    ok: true,
    data: {
      appName,
      description: description || null,
      callbackUrl: callbackUrlResult.value,
      defaultReturnTo: defaultReturnToResult.value,
      allowedProviders: allowedProvidersResult.value,
      isActive: typeof input.isActive === "boolean" ? input.isActive : true,
    },
  };
}
