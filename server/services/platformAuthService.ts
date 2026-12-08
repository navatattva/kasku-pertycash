import crypto from 'node:crypto';
import type {
  PlatformAdminPublic,
  PlatformAuthBundle,
  PlatformAuthStatus,
} from '../../src/types/pettycash.ts';
import {
  isValidEmailFormat,
  normalizeEmailAddress,
  validatePasswordStrength,
} from '../../src/utils/pettycashLogic.ts';
import {
  hashPasswordScrypt,
  signPlatformAccessToken,
  verifyPasswordScrypt,
} from '../authCrypto.ts';
import {
  type PlatformAdminRecord,
  type PlatformSessionRecord,
  memoryDb,
  writeDbAtomically,
} from '../db.ts';
import {
  ensureTenantRegistry,
  getActiveImpersonationInfo,
} from './superadminService.ts';

const PLATFORM_SESSION_TTL_HOURS = 8;

function ensurePlatformStore(): {
  admins: PlatformAdminRecord[];
  sessions: PlatformSessionRecord[];
} {
  if (!Array.isArray(memoryDb.platformAdmins)) {
    memoryDb.platformAdmins = [];
  }
  if (!Array.isArray(memoryDb.platformSessions)) {
    memoryDb.platformSessions = [];
  }
  return {
    admins: memoryDb.platformAdmins,
    sessions: memoryDb.platformSessions,
  };
}

function getEnvPlatformCredentials(): {
  configured: boolean;
  email: string;
  password: string;
} {
  const password = (process.env.PLATFORM_SUPERADMIN_PASSWORD ?? '').trim();
  const email = normalizeEmailAddress(
    process.env.PLATFORM_SUPERADMIN_EMAIL ?? ''
  );
  return {
    configured: password.length > 0 && isValidEmailFormat(email),
    email,
    password,
  };
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function maskEmailHint(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '';
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] ?? '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

export function getPlatformAuthStatus(): PlatformAuthStatus {
  const { admins } = ensurePlatformStore();
  const envCreds = getEnvPlatformCredentials();
  return {
    needsClaim: !envCreds.configured && admins.length === 0,
    hasEnvCredentials: envCreds.configured,
    ...(envCreds.configured
      ? { envEmailHint: maskEmailHint(envCreds.email) }
      : {}),
  };
}

function issuePlatformSessionBundle(
  admin: PlatformAdminPublic,
  nowMs: number = Date.now()
): { bundle: PlatformAuthBundle; session: PlatformSessionRecord } {
  const { sessions } = ensurePlatformStore();
  const sessionId = `pses-${crypto.randomUUID().slice(0, 12)}`;
  const ttlSeconds = PLATFORM_SESSION_TTL_HOURS * 3600;
  const nowIso = new Date(nowMs).toISOString();
  const { token, expiresAtIso } = signPlatformAccessToken({
    adminId: admin.id,
    sessionId,
    email: admin.email,
    ttlSeconds,
    nowMs,
  });

  const session: PlatformSessionRecord = {
    id: sessionId,
    adminId: admin.id,
    adminEmail: admin.email,
    adminName: admin.name,
    source: admin.source,
    issuedAt: nowIso,
    expiresAt: expiresAtIso,
    revoked: false,
  };

  memoryDb.platformSessions = [session, ...sessions].slice(0, 60);

  return {
    session,
    bundle: {
      accessToken: token,
      accessTokenExpiresAt: expiresAtIso,
      sessionId,
      admin,
      impersonation: null,
    },
  };
}

export function toPublicPlatformAdmin(
  record: PlatformAdminRecord
): PlatformAdminPublic {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    source: 'database',
    lastLoginAt: record.lastLoginAt,
    createdAt: record.createdAt,
  };
}

/**
 * One-time inline setup/claim route for the Platform Owner when env credentials
 * are not configured and no platform admin has been claimed yet.
 * Automatically locks itself once claimed or when PLATFORM_SUPERADMIN_PASSWORD is set.
 */
export function claimFirstPlatformAdmin(params: {
  name: string;
  email: string;
  password: string;
}): {
  ok: boolean;
  status?: number;
  error?: string;
  bundle?: PlatformAuthBundle;
} {
  const { admins } = ensurePlatformStore();
  const envCreds = getEnvPlatformCredentials();

  if (envCreds.configured) {
    return {
      ok: false,
      status: 409,
      error:
        'Kredensial Platform Super Admin sudah diatur lewat environment server. Silakan login langsung.',
    };
  }

  if (admins.length > 0) {
    return {
      ok: false,
      status: 409,
      error:
        'Akun Platform Super Admin sudah diklaim. Gunakan form login Portal Platform.',
    };
  }

  const name = String(params.name ?? '').trim();
  if (name.length < 2 || name.length > 80) {
    return {
      ok: false,
      status: 400,
      error: 'Nama pemilik platform wajib diisi (2–80 karakter).',
    };
  }

  const email = normalizeEmailAddress(String(params.email ?? ''));
  if (!isValidEmailFormat(email)) {
    return {
      ok: false,
      status: 400,
      error: 'Format alamat email tidak valid.',
    };
  }

  const pwdCheck = validatePasswordStrength(String(params.password ?? ''));
  if (!pwdCheck.valid) {
    return {
      ok: false,
      status: 400,
      error: pwdCheck.error,
    };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const { salt, hash } = hashPasswordScrypt(params.password);

  const record: PlatformAdminRecord = {
    id: `padm-${crypto.randomUUID().slice(0, 8)}`,
    email,
    name,
    passwordSalt: salt,
    passwordHash: hash,
    active: true,
    lastLoginAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  memoryDb.platformAdmins = [record];
  ensureTenantRegistry();

  const { bundle } = issuePlatformSessionBundle(
    toPublicPlatformAdmin(record),
    nowMs
  );
  writeDbAtomically(memoryDb);
  return { ok: true, bundle };
}

export function loginPlatformAdmin(params: {
  email: string;
  password: string;
}): {
  ok: boolean;
  status?: number;
  error?: string;
  bundle?: PlatformAuthBundle;
} {
  const email = normalizeEmailAddress(String(params.email ?? ''));
  const password = String(params.password ?? '');

  if (!email || !password) {
    return {
      ok: false,
      status: 400,
      error: 'Email dan kata sandi Platform Super Admin wajib diisi.',
    };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const envCreds = getEnvPlatformCredentials();

  // Configured server env credentials always take precedence over claimed DB fallback
  if (envCreds.configured) {
    const emailOk = timingSafeStringEqual(email, envCreds.email);
    const pwdOk = timingSafeStringEqual(password, envCreds.password);
    if (!emailOk || !pwdOk) {
      return {
        ok: false,
        status: 401,
        error: 'Email atau kata sandi Platform Super Admin salah.',
      };
    }
    ensureTenantRegistry();
    const envAdmin: PlatformAdminPublic = {
      id: 'padm-env-root',
      email: envCreds.email,
      name: 'Platform Owner',
      source: 'env',
      lastLoginAt: nowIso,
      createdAt: nowIso,
    };
    const { bundle } = issuePlatformSessionBundle(envAdmin, nowMs);
    writeDbAtomically(memoryDb);
    return { ok: true, bundle };
  }

  const { admins } = ensurePlatformStore();
  if (admins.length === 0) {
    return {
      ok: false,
      status: 400,
      error:
        'Akun Platform Super Admin belum diklaim. Lakukan setup awal terlebih dahulu.',
    };
  }

  const matched = admins.find((a) => a.active && a.email === email);
  if (
    !matched ||
    !verifyPasswordScrypt(password, matched.passwordSalt, matched.passwordHash)
  ) {
    return {
      ok: false,
      status: 401,
      error: 'Email atau kata sandi Platform Super Admin salah.',
    };
  }

  matched.lastLoginAt = nowIso;
  matched.updatedAt = nowIso;
  ensureTenantRegistry();

  const { bundle } = issuePlatformSessionBundle(
    toPublicPlatformAdmin(matched),
    nowMs
  );
  writeDbAtomically(memoryDb);
  return { ok: true, bundle };
}

export function logoutPlatformSession(
  session: PlatformSessionRecord,
  reason = 'Logout manual Platform Super Admin'
): void {
  session.revoked = true;
  session.revokedReason = reason;
  session.impersonatingTenantId = undefined;
  session.impersonatedAt = undefined;
  session.impersonationExpiresAt = undefined;
  session.impersonationReason = undefined;
  writeDbAtomically(memoryDb);
}

export function resolvePlatformSessionInfo(
  session: PlatformSessionRecord,
  nowMs: number = Date.now()
): {
  admin: PlatformAdminPublic;
  impersonation: ReturnType<typeof getActiveImpersonationInfo>;
} {
  const actor = {
    id: session.adminId,
    name: session.adminName,
    email: session.adminEmail,
  };
  const impersonation = getActiveImpersonationInfo(session, actor, nowMs);
  return {
    admin: {
      id: session.adminId,
      email: session.adminEmail,
      name: session.adminName,
      source: session.source,
      createdAt: session.issuedAt,
      lastLoginAt: session.issuedAt,
    },
    impersonation,
  };
}
