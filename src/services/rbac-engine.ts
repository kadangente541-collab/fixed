export type EnterpriseRole =
  | 'SUPER_ADMIN'
  | 'ORGANIZATION_ADMIN'
  | 'FINANCE_DIRECTOR'
  | 'FINANCE_MANAGER'
  | 'FINANCIAL_CONTROLLER'
  | 'ASSET_MANAGER'
  | 'PROCUREMENT'
  | 'MAINTENANCE_MANAGER'
  | 'AUDITOR'
  | 'READ_ONLY_EXECUTIVE';

export type RbacPermission =
  | 'WORKSPACE_READ'
  | 'ASSET_WRITE'
  | 'ACQUISITION_WRITE'
  | 'CAPEX_WRITE'
  | 'LEASE_WRITE'
  | 'DEPRECIATION_RUN'
  | 'VALUATION_POST'
  | 'DISPOSAL_POST'
  | 'PERIOD_LOCK'
  | 'MAINTENANCE_WRITE'
  | 'APPROVAL_DECIDE'
  | 'AI_COPILOT_USE'
  | 'AI_INSIGHT_REVIEW'
  | 'DOCUMENT_UPLOAD'
  | 'DOCUMENT_VERIFY'
  | 'SYNTHETIC_MANAGE'
  | 'ORG_ADMIN'
  | 'AUDIT_EXPORT';

export interface RoleDefinition {
  role: EnterpriseRole;
  label: string;
  tier: number; // higher = broader authority
  description: string;
  approvalLimitIdr: number | null; // null = unlimited
  permissions: RbacPermission[];
}

export const ALL_PERMISSIONS: RbacPermission[] = [
  'WORKSPACE_READ',
  'ASSET_WRITE',
  'ACQUISITION_WRITE',
  'CAPEX_WRITE',
  'LEASE_WRITE',
  'DEPRECIATION_RUN',
  'VALUATION_POST',
  'DISPOSAL_POST',
  'PERIOD_LOCK',
  'MAINTENANCE_WRITE',
  'APPROVAL_DECIDE',
  'AI_COPILOT_USE',
  'AI_INSIGHT_REVIEW',
  'DOCUMENT_UPLOAD',
  'DOCUMENT_VERIFY',
  'SYNTHETIC_MANAGE',
  'ORG_ADMIN',
  'AUDIT_EXPORT',
];

export const ROLE_MATRIX: RoleDefinition[] = [
  {
    role: 'SUPER_ADMIN',
    label: 'Super Admin',
    tier: 100,
    description: 'Full platform & holding governance authority across all entities and controls.',
    approvalLimitIdr: null,
    permissions: [...ALL_PERMISSIONS],
  },
  {
    role: 'ORGANIZATION_ADMIN',
    label: 'Organization Admin',
    tier: 90,
    description: 'Holding structure, entity provisioning, fiscal policies, and synthetic simulations.',
    approvalLimitIdr: 50_000_000_000,
    permissions: [
      'WORKSPACE_READ',
      'ASSET_WRITE',
      'ACQUISITION_WRITE',
      'CAPEX_WRITE',
      'LEASE_WRITE',
      'DEPRECIATION_RUN',
      'VALUATION_POST',
      'DISPOSAL_POST',
      'PERIOD_LOCK',
      'MAINTENANCE_WRITE',
      'APPROVAL_DECIDE',
      'AI_COPILOT_USE',
      'AI_INSIGHT_REVIEW',
      'DOCUMENT_UPLOAD',
      'DOCUMENT_VERIFY',
      'SYNTHETIC_MANAGE',
      'ORG_ADMIN',
      'AUDIT_EXPORT',
    ],
  },
  {
    role: 'FINANCE_DIRECTOR',
    label: 'Finance Director (CFO)',
    tier: 85,
    description: 'Executive sign-off for high-value disposals, revaluations, period locks, and CAPEX.',
    approvalLimitIdr: null,
    permissions: [
      'WORKSPACE_READ',
      'ASSET_WRITE',
      'CAPEX_WRITE',
      'LEASE_WRITE',
      'DEPRECIATION_RUN',
      'VALUATION_POST',
      'DISPOSAL_POST',
      'PERIOD_LOCK',
      'APPROVAL_DECIDE',
      'AI_COPILOT_USE',
      'AI_INSIGHT_REVIEW',
      'DOCUMENT_UPLOAD',
      'DOCUMENT_VERIFY',
      'SYNTHETIC_MANAGE',
      'AUDIT_EXPORT',
    ],
  },
  {
    role: 'FINANCE_MANAGER',
    label: 'Finance Manager',
    tier: 70,
    description: 'Manages depreciation runs, lease modifications, fiscal policy, and mid-tier approvals.',
    approvalLimitIdr: 5_000_000_000,
    permissions: [
      'WORKSPACE_READ',
      'ASSET_WRITE',
      'ACQUISITION_WRITE',
      'CAPEX_WRITE',
      'LEASE_WRITE',
      'DEPRECIATION_RUN',
      'VALUATION_POST',
      'DISPOSAL_POST',
      'PERIOD_LOCK',
      'APPROVAL_DECIDE',
      'AI_COPILOT_USE',
      'AI_INSIGHT_REVIEW',
      'DOCUMENT_UPLOAD',
      'DOCUMENT_VERIFY',
      'AUDIT_EXPORT',
    ],
  },
  {
    role: 'FINANCIAL_CONTROLLER',
    label: 'Financial Controller',
    tier: 75,
    description: 'Ledger integrity, PSAK/IFRS/Fiscal reconciliation, depreciation, and period controls.',
    approvalLimitIdr: 10_000_000_000,
    permissions: [
      'WORKSPACE_READ',
      'ASSET_WRITE',
      'ACQUISITION_WRITE',
      'CAPEX_WRITE',
      'LEASE_WRITE',
      'DEPRECIATION_RUN',
      'VALUATION_POST',
      'DISPOSAL_POST',
      'PERIOD_LOCK',
      'MAINTENANCE_WRITE',
      'APPROVAL_DECIDE',
      'AI_COPILOT_USE',
      'AI_INSIGHT_REVIEW',
      'DOCUMENT_UPLOAD',
      'DOCUMENT_VERIFY',
      'SYNTHETIC_MANAGE',
      'ORG_ADMIN',
      'AUDIT_EXPORT',
    ],
  },
  {
    role: 'ASSET_MANAGER',
    label: 'Asset Manager',
    tier: 55,
    description: 'Registers assets, transfers, physical verifications, insurance, and component tracking.',
    approvalLimitIdr: 500_000_000,
    permissions: [
      'WORKSPACE_READ',
      'ASSET_WRITE',
      'ACQUISITION_WRITE',
      'MAINTENANCE_WRITE',
      'AI_COPILOT_USE',
      'DOCUMENT_UPLOAD',
      'AUDIT_EXPORT',
    ],
  },
  {
    role: 'PROCUREMENT',
    label: 'Procurement Officer',
    tier: 45,
    description: 'Creates purchase acquisitions, CIP expenditures, and uploads vendor PO/Invoice docs.',
    approvalLimitIdr: 250_000_000,
    permissions: [
      'WORKSPACE_READ',
      'ACQUISITION_WRITE',
      'CAPEX_WRITE',
      'DOCUMENT_UPLOAD',
      'AI_COPILOT_USE',
    ],
  },
  {
    role: 'MAINTENANCE_MANAGER',
    label: 'Maintenance Manager',
    tier: 45,
    description: 'Logs and completes maintenance work orders, spare parts, downtime, and reliability.',
    approvalLimitIdr: 100_000_000,
    permissions: [
      'WORKSPACE_READ',
      'MAINTENANCE_WRITE',
      'DOCUMENT_UPLOAD',
      'AI_COPILOT_USE',
    ],
  },
  {
    role: 'AUDITOR',
    label: 'Internal / External Auditor',
    tier: 35,
    description: 'Read-only access to all ledgers, audit trails, data quality, and multi-format reports.',
    approvalLimitIdr: 0,
    permissions: ['WORKSPACE_READ', 'AI_COPILOT_USE', 'AUDIT_EXPORT'],
  },
  {
    role: 'READ_ONLY_EXECUTIVE',
    label: 'Read-Only Executive',
    tier: 25,
    description: 'Executive dashboard, KPI drilldown, scenario simulator, and copilot Q&A without write access.',
    approvalLimitIdr: 0,
    permissions: ['WORKSPACE_READ', 'AI_COPILOT_USE', 'AUDIT_EXPORT'],
  },
];

const ROLE_ALIAS_MAP: Record<string, EnterpriseRole> = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  HOLDING_ADMIN: 'ORGANIZATION_ADMIN',
  ORGANIZATION_ADMIN: 'ORGANIZATION_ADMIN',
  CFO: 'FINANCE_DIRECTOR',
  FINANCE_DIRECTOR: 'FINANCE_DIRECTOR',
  FINANCE_MANAGER: 'FINANCE_MANAGER',
  CONTROLLER: 'FINANCIAL_CONTROLLER',
  FINANCIAL_CONTROLLER: 'FINANCIAL_CONTROLLER',
  ACCOUNTANT: 'FINANCIAL_CONTROLLER',
  ASSET_MANAGER: 'ASSET_MANAGER',
  PROCUREMENT: 'PROCUREMENT',
  MAINTENANCE_MANAGER: 'MAINTENANCE_MANAGER',
  INTERNAL_AUDITOR: 'AUDITOR',
  AUDITOR: 'AUDITOR',
  READ_ONLY_EXECUTIVE: 'READ_ONLY_EXECUTIVE',
};

export function normalizeRole(rawRole?: string | null): EnterpriseRole {
  const key = String(rawRole || 'FINANCIAL_CONTROLLER').trim().toUpperCase();
  return ROLE_ALIAS_MAP[key] || 'FINANCIAL_CONTROLLER';
}

export function getRoleDefinition(rawRole?: string | null): RoleDefinition {
  const normalized = normalizeRole(rawRole);
  return (
    ROLE_MATRIX.find((r) => r.role === normalized) ||
    ROLE_MATRIX.find((r) => r.role === 'FINANCIAL_CONTROLLER')!
  );
}

export function hasPermission(rawRole: string | null | undefined, permission: RbacPermission): boolean {
  const def = getRoleDefinition(rawRole);
  return def.permissions.includes(permission);
}

export function checkApprovalAuthority(params: {
  actorRole: string | null | undefined;
  actorEmail: string;
  requestedBy: string;
  requiredRole: string;
  amount: number;
}): { allowed: boolean; reason?: string } {
  const actorDef = getRoleDefinition(params.actorRole);

  if (!actorDef.permissions.includes('APPROVAL_DECIDE')) {
    return {
      allowed: false,
      reason: `Role ${actorDef.role} does not hold APPROVAL_DECIDE permission.`,
    };
  }

  // Maker-Checker rule: creator cannot self-approve
  if (
    params.requestedBy &&
    params.actorEmail &&
    params.requestedBy.trim().toLowerCase() === params.actorEmail.trim().toLowerCase()
  ) {
    return {
      allowed: false,
      reason:
        'Maker-Checker enforcement: The requester who initiated this transaction cannot approve or reject their own request.',
    };
  }

  const requiredDef = getRoleDefinition(params.requiredRole);
  if (actorDef.tier < requiredDef.tier) {
    return {
      allowed: false,
      reason: `Approval requires ${requiredDef.role} (tier ${requiredDef.tier}) or higher. Active role ${actorDef.role} has tier ${actorDef.tier}.`,
    };
  }

  if (actorDef.approvalLimitIdr !== null && params.amount > actorDef.approvalLimitIdr) {
    return {
      allowed: false,
      reason: `Transaction amount exceeds ${actorDef.role} approval limit (${actorDef.approvalLimitIdr.toLocaleString('en-US')} IDR). Escalate to Finance Director or Super Admin.`,
    };
  }

  return { allowed: true };
}
