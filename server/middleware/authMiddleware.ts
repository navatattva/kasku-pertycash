import type { NextFunction, Request, Response } from 'express';
import type {
  ImpersonationSessionInfo,
  PermissionKey,
  RbacRole,
} from '../../src/types/pettycash.ts';
import { hasPermission } from '../../src/utils/pettycashLogic.ts';
import {
  verifyAccessToken,
  verifyPlatformAccessToken,
} from '../authCrypto.ts';
import {
  type AuthSessionRecord,
  type AuthUserRecord,
  type PlatformSessionRecord,
  memoryDb,
  writeDbAtomically,
} from '../db.ts';
import { appendAuditTrailLog } from '../services/activityLogService.ts';
import {
  type PlatformActor,
  getActiveImpersonationInfo,
  IMPERSONATION_READ_ONLY_PERMISSIONS,
  recordBlockedImpersonationWrite,
} from '../services/superadminService.ts';
import { closeSseForSession } from '../sse.ts';

export interface AuthenticatedContext {
  user: AuthUserRecord;
  role: RbacRole;
  permissions: PermissionKey[];
  session: AuthSessionRecord;
  isPlatformSuperAdmin: boolean;
  impersonation: ImpersonationSessionInfo | null;
}

export interface PlatformAuthenticatedContext {
  actor: PlatformActor;
  session: PlatformSessionRecord;
  impersonation: ImpersonationSessionInfo | null;
}

const SAFE_READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const IMPERSONATION_MUTATION_ALLOWLIST = new Set([
  'POST:/api/superadmin/impersonation/stop',
  'POST:/api/superadmin/auth/logout',
  'POST:/api/auth/logout',
  'PATCH:/api/auth/last-tab',
]);

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
      platformAuth?: PlatformAuthenticatedContext;
    }
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function authenticateRequest(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Autentikasi diperlukan. Silakan login terlebih dahulu.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  const nowMs = Date.now();

  // Check if token is a Platform Super Admin token (allowed on tenant routes ONLY while impersonating read-only)
  const platformVerified = verifyPlatformAccessToken(token, nowMs);
  if (platformVerified.valid && platformVerified.payload) {
    const pSession = (memoryDb.platformSessions ?? []).find(
      (s) => s.id === platformVerified.payload!.sid
    );
    if (!pSession || pSession.revoked || new Date(pSession.expiresAt).getTime() <= nowMs) {
      res.status(401).json({
        error: 'Sesi Platform Super Admin telah berakhir atau dicabut.',
        code: 'SESSION_EXPIRED',
      });
      return;
    }
    const actor: PlatformActor = {
      id: pSession.adminId,
      name: pSession.adminName,
      email: pSession.adminEmail,
    };
    const impersonation = getActiveImpersonationInfo(pSession, actor, nowMs);
    if (!impersonation) {
      res.status(403).json({
        error:
          'Pilih tenant dan aktifkan mode Impersonate Read-Only dari Console Super Admin untuk melihat data workspace tenant.',
        code: 'PLATFORM_IMPERSONATION_REQUIRED',
      });
      return;
    }

    const syntheticUser: AuthUserRecord = {
      id: actor.id,
      email: actor.email,
      name: `${actor.name} (Platform Read-Only)`,
      roleId: 'platform-readonly',
      passwordSalt: '',
      passwordHash: '',
      active: true,
      lastVisitedTab: 'dashboard',
      failedLoginCount: 0,
      createdAt: pSession.issuedAt,
      updatedAt: pSession.issuedAt,
    };
    const syntheticRole: RbacRole = {
      id: 'platform-readonly',
      name: 'Platform Super Admin (Read-Only)',
      slug: 'platform-readonly',
      description: 'Mode audit baca-saja lintas tenant.',
      permissions: [...IMPERSONATION_READ_ONLY_PERMISSIONS],
      isSystem: true,
      updatedAt: pSession.issuedAt,
    };
    const syntheticSession: AuthSessionRecord = {
      id: pSession.id,
      userId: actor.id,
      refreshTokenHash: '',
      issuedAt: pSession.issuedAt,
      expiresAt: pSession.expiresAt,
      refreshCount: 0,
      revoked: false,
      impersonatingTenantId: impersonation.tenantId,
      impersonatedAt: impersonation.startedAt,
      impersonationExpiresAt: impersonation.expiresAt,
      impersonationReason: impersonation.reason,
    };

    req.platformAuth = { actor, session: pSession, impersonation };
    req.auth = {
      user: syntheticUser,
      role: syntheticRole,
      permissions: [...IMPERSONATION_READ_ONLY_PERMISSIONS],
      session: syntheticSession,
      isPlatformSuperAdmin: true,
      impersonation,
    };

    if (!SAFE_READ_METHODS.has(req.method.toUpperCase())) {
      const normalizedPath = req.path.replace(/\/+$/, '') || '/';
      const routeKey = `${req.method.toUpperCase()}:${normalizedPath}`;
      if (!IMPERSONATION_MUTATION_ALLOWLIST.has(routeKey)) {
        recordBlockedImpersonationWrite({
          impersonation,
          actor,
          method: req.method.toUpperCase(),
          path: normalizedPath,
        });
        res.status(403).json({
          error: `Mode Impersonate Read-Only aktif pada tenant "${impersonation.tenantName}". Semua aksi ubah/simpan/hapus diblokir oleh server.`,
          code: 'READ_ONLY_IMPERSONATION',
        });
        return;
      }
    }
    next();
    return;
  }

  const verified = verifyAccessToken(token, nowMs);
  if (!verified.valid || !verified.payload) {
    if (verified.expired && verified.payload) {
      const expiredSession = memoryDb.authSessions.find(
        (s) => s.id === verified.payload?.sid
      );
      if (
        expiredSession &&
        !expiredSession.revoked &&
        new Date(expiredSession.expiresAt).getTime() <= nowMs
      ) {
        const user = memoryDb.authUsers.find(
          (u) => u.id === expiredSession.userId
        );
        const role = user
          ? memoryDb.rbacRoles.find((r) => r.id === user.roleId)
          : undefined;
        expiredSession.revoked = true;
        expiredSession.revokedReason = 'Sesi refresh kedaluwarsa otomatis';
        appendAuditTrailLog({
          actionType: 'auth_session_expired',
          entityType: 'auth_session',
          entityId: expiredSession.id,
          referenceNumber: expiredSession.id.toUpperCase(),
          title: `Sesi berakhir otomatis untuk ${user?.email ?? expiredSession.userId}`,
          departmentId: 'SECURITY',
          departmentName: 'Autentikasi & Sesi',
          requesterName: user?.email ?? '-',
          amount: 0,
          decision: 'warning',
          actorName: user?.name ?? 'Sistem',
          actorRole: role?.name ?? 'User',
          note: 'Masa berlaku sesi & refresh token telah habis.',
          timestamp: new Date(nowMs).toISOString(),
        });
        writeDbAtomically(memoryDb);
        closeSseForSession(expiredSession.id, 'SESSION_EXPIRED');
        res.status(401).json({
          error: 'Sesi Anda telah habis. Anda telah logout otomatis.',
          code: 'SESSION_EXPIRED',
        });
        return;
      }

      res.status(401).json({
        error: 'Token akses telah kedaluwarsa. Memperbarui token...',
        code: 'TOKEN_EXPIRED',
      });
      return;
    }

    res.status(401).json({
      error: 'Token autentikasi tidak valid.',
      code: 'INVALID_TOKEN',
    });
    return;
  }

  const session = memoryDb.authSessions.find(
    (s) => s.id === verified.payload!.sid
  );
  if (!session || session.revoked) {
    res.status(401).json({
      error: 'Sesi sudah dicabut atau logout. Silakan login kembali.',
      code: 'SESSION_REVOKED',
    });
    return;
  }

  if (new Date(session.expiresAt).getTime() <= nowMs) {
    const user = memoryDb.authUsers.find((u) => u.id === session.userId);
    const role = user
      ? memoryDb.rbacRoles.find((r) => r.id === user.roleId)
      : undefined;
    session.revoked = true;
    session.revokedReason = 'Masa berlaku sesi habis';
    appendAuditTrailLog({
      actionType: 'auth_session_expired',
      entityType: 'auth_session',
      entityId: session.id,
      referenceNumber: session.id.toUpperCase(),
      title: `Sesi kedaluwarsa otomatis (${user?.email ?? session.userId})`,
      departmentId: 'SECURITY',
      departmentName: 'Autentikasi & Sesi',
      requesterName: user?.email ?? '-',
      amount: 0,
      decision: 'warning',
      actorName: user?.name ?? 'Sistem',
      actorRole: role?.name ?? 'User',
      note: 'Refresh session TTL terlampaui; sesi ditutup otomatis.',
      timestamp: new Date(nowMs).toISOString(),
    });
    writeDbAtomically(memoryDb);
    closeSseForSession(session.id, 'SESSION_EXPIRED');
    res.status(401).json({
      error: 'Sesi Anda telah habis. Silakan login kembali.',
      code: 'SESSION_EXPIRED',
    });
    return;
  }

  const user = memoryDb.authUsers.find(
    (u) => u.id === verified.payload!.sub && u.active
  );
  if (!user) {
    res.status(401).json({
      error: 'Akun pengguna tidak ditemukan atau berstatus nonaktif.',
      code: 'USER_INACTIVE',
    });
    return;
  }

  const role = memoryDb.rbacRoles.find((r) => r.id === user.roleId);
  if (!role) {
    res.status(403).json({
      error: 'Role akses pengguna tidak ditemukan pada sistem RBAC.',
      code: 'ROLE_NOT_FOUND',
    });
    return;
  }

  req.auth = {
    user,
    role,
    permissions: role.permissions,
    session,
    isPlatformSuperAdmin: false,
    impersonation: null,
  };

  next();
}

export function authenticatePlatformAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Autentikasi Platform Super Admin diperlukan.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  const nowMs = Date.now();
  const verified = verifyPlatformAccessToken(token, nowMs);
  if (!verified.valid || !verified.payload) {
    // If a regular tenant access token is presented, return explicit 403 SUPERADMIN_REQUIRED
    const tenantTokenCheck = verifyAccessToken(token, nowMs);
    if (tenantTokenCheck.valid) {
      res.status(403).json({
        error:
          'Akses ditolak: Akun tenant tidak dapat mengakses Portal Platform Super Admin.',
        code: 'SUPERADMIN_REQUIRED',
      });
      return;
    }
    res.status(401).json({
      error: verified.expired
        ? 'Sesi Platform Super Admin telah kedaluwarsa. Silakan login kembali.'
        : 'Token Platform Super Admin tidak valid.',
      code: verified.expired ? 'SESSION_EXPIRED' : 'INVALID_TOKEN',
    });
    return;
  }

  const session = (memoryDb.platformSessions ?? []).find(
    (s) => s.id === verified.payload!.sid
  );
  if (
    !session ||
    session.revoked ||
    new Date(session.expiresAt).getTime() <= nowMs
  ) {
    res.status(401).json({
      error: 'Sesi Platform Super Admin sudah berakhir atau dicabut.',
      code: 'SESSION_EXPIRED',
    });
    return;
  }

  const actor: PlatformActor = {
    id: session.adminId,
    name: session.adminName,
    email: session.adminEmail,
  };
  const impersonation = getActiveImpersonationInfo(session, actor, nowMs);

  req.platformAuth = {
    actor,
    session,
    impersonation,
  };

  // Block mutating platform controls while impersonating (except stopping impersonation or logging out)
  if (impersonation && !SAFE_READ_METHODS.has(req.method.toUpperCase())) {
    const normalizedPath = req.path.replace(/\/+$/, '') || '/';
    const routeKey = `${req.method.toUpperCase()}:${normalizedPath}`;
    if (!IMPERSONATION_MUTATION_ALLOWLIST.has(routeKey)) {
      recordBlockedImpersonationWrite({
        impersonation,
        actor,
        method: req.method.toUpperCase(),
        path: normalizedPath,
      });
      res.status(403).json({
        error: `Mode Impersonate Read-Only aktif pada tenant "${impersonation.tenantName}". Keluar dari mode impersonate terlebih dahulu sebelum mengubah kontrol tenant.`,
        code: 'READ_ONLY_IMPERSONATION',
      });
      return;
    }
  }

  next();
}

export function requirePlatformSuperAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.platformAuth) {
    res.status(403).json({
      error: 'Akses ditolak: Khusus Platform Super Admin.',
      code: 'SUPERADMIN_REQUIRED',
    });
    return;
  }
  next();
}

export function requirePermission(
  required: PermissionKey | PermissionKey[]
) {
  const requiredList = Array.isArray(required) ? required : [required];
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({
        error: 'Autentikasi diperlukan.',
        code: 'UNAUTHORIZED',
      });
      return;
    }
    const allowed = requiredList.some((perm) =>
      hasPermission(req.auth!.permissions, perm)
    );
    if (!allowed) {
      res.status(403).json({
        error: `Akses ditolak (RBAC): Role "${req.auth.role.name}" tidak memiliki izin untuk aksi atau menu ini.`,
        code: 'FORBIDDEN',
        requiredPermissions: requiredList,
      });
      return;
    }
    next();
  };
}
