import type { Request, Response, NextFunction } from 'express';
import { and, asc, eq } from 'drizzle-orm';
import { getOrCreateUser } from '../db/users.ts';
import { db } from '../db/index.ts';
import { companyMemberships, companies, users } from '../db/schema.ts';
import { normalizeRole, hasPermission, type RbacPermission } from '../services/rbac-engine.ts';

export interface AuthUserRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string | null;
  role: string;
}

export interface AuthRequest extends Request {
  dbUser?: AuthUserRecord;
}

let cachedWorkspaceUser: AuthUserRecord | null = null;

export function invalidateCachedWorkspaceUser() {
  cachedWorkspaceUser = null;
}

async function resolveDefaultWorkspaceUser(): Promise<AuthUserRecord> {
  if (cachedWorkspaceUser) {
    return cachedWorkspaceUser;
  }

  const existing = await db.select().from(users).orderBy(asc(users.createdAt)).limit(1);
  if (existing[0]) {
    cachedWorkspaceUser = existing[0];
    return existing[0];
  }

  const created = await getOrCreateUser(
    'valora-workspace-operator',
    'controller@valora.id',
    'Enterprise Controller'
  );
  cachedWorkspaceUser = created;
  return created;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    req.dbUser = await resolveDefaultWorkspaceUser();
    next();
  } catch (error) {
    console.error('Error resolving workspace user:', error);
    return res.status(500).json({ error: 'Failed to initialize workspace session' });
  }
};

export async function verifyCompanyAccess(
  userId: string,
  companyId: string,
  activeOperatorRole?: string
): Promise<{ allowed: boolean; role: string; company?: typeof companies.$inferSelect }> {
  const membership = await db
    .select()
    .from(companyMemberships)
    .where(and(eq(companyMemberships.userId, userId), eq(companyMemberships.companyId, companyId)))
    .limit(1);

  const companyRows = await db
    .select()
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);

  if (!companyRows[0]) {
    return { allowed: false, role: 'NONE' };
  }

  const userRows = await db
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const operatorRole = normalizeRole(activeOperatorRole || userRows[0]?.role);

  if (membership[0]) {
    return { allowed: true, role: operatorRole, company: companyRows[0] };
  }

  // Check if user has Holding Admin / Finance Director / Controller / Auditor membership on parent holding company
  if (companyRows[0].parentCompanyId) {
    const parentMembership = await db
      .select()
      .from(companyMemberships)
      .where(
        and(
          eq(companyMemberships.userId, userId),
          eq(companyMemberships.companyId, companyRows[0].parentCompanyId)
        )
      )
      .limit(1);

    if (
      parentMembership[0] &&
      [
        'SUPER_ADMIN',
        'HOLDING_ADMIN',
        'ORGANIZATION_ADMIN',
        'CFO',
        'FINANCE_DIRECTOR',
        'FINANCE_MANAGER',
        'CONTROLLER',
        'FINANCIAL_CONTROLLER',
        'INTERNAL_AUDITOR',
        'AUDITOR',
        'READ_ONLY_EXECUTIVE',
      ].includes(parentMembership[0].role)
    ) {
      return { allowed: true, role: operatorRole, company: companyRows[0] };
    }
  }

  return { allowed: false, role: 'NONE' };
}

export function enforcePermission(
  role: string | undefined,
  permission: RbacPermission,
  res: Response
): boolean {
  const normalized = normalizeRole(role);
  if (!hasPermission(normalized, permission)) {
    res.status(403).json({
      error: `Access denied for role ${normalized}: missing permission ${permission}.`,
      code: 'RBAC_FORBIDDEN',
      role: normalized,
      requiredPermission: permission,
    });
    return false;
  }
  return true;
}
