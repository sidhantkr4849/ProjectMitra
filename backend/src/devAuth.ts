export const developmentRoles = [
  'GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER', 'GOVERNMENT_EMPLOYEE', 'CONTRACTOR', 'FIELD_ENGINEER', 'CITIZEN'
] as const;
export type DevelopmentRole = typeof developmentRoles[number];

export const developmentAccounts: Record<DevelopmentRole, { name: string; email: string; role: DevelopmentRole; organization: string }> = {
  GOVERNMENT_ADMIN: {
    name: 'Demo Government Admin',
    email: 'admin@projectmitra.local',
    role: 'GOVERNMENT_ADMIN',
    organization: 'ProjectMitra Development Demo'
  },
  GOVERNMENT_OFFICER: {
    name: 'Demo Government Officer',
    email: 'officer@projectmitra.local',
    role: 'GOVERNMENT_OFFICER',
    organization: 'ProjectMitra Development Demo'
  },
  GOVERNMENT_EMPLOYEE: {
    name: 'Demo Government Employee',
    email: 'employee@projectmitra.local',
    role: 'GOVERNMENT_EMPLOYEE',
    organization: 'ProjectMitra Development Demo'
  },
  CONTRACTOR: {
    name: 'Demo Contractor',
    email: 'contractor@projectmitra.local',
    role: 'CONTRACTOR',
    organization: 'ProjectMitra Development Demo'
  },
  FIELD_ENGINEER: {
    name: 'Demo Field Engineer',
    email: 'engineer@projectmitra.local',
    role: 'FIELD_ENGINEER',
    organization: 'ProjectMitra Development Demo'
  },
  CITIZEN: {
    name: 'Demo Citizen',
    email: 'citizen@projectmitra.local',
    role: 'CITIZEN',
    organization: 'Public Citizen Demo'
  }
};

export function resolveDevelopmentAuthConfig(nodeEnv: string | undefined, autoLogin: string | undefined, defaultRole: string | undefined, productionDemoLogin: string | undefined = undefined) {
  const normalizedDefault = developmentRoles.find(role => role === defaultRole) || 'GOVERNMENT_ADMIN';
  return {
    enabled: (nodeEnv === 'development' && autoLogin === 'true') || (nodeEnv === 'production' && productionDemoLogin === 'true'),
    developmentAutoLogin: nodeEnv === 'development' && autoLogin === 'true',
    productionReadOnlyDemo: nodeEnv === 'production' && productionDemoLogin === 'true',
    defaultRole: normalizedDefault
  };
}

export function isDevelopmentRole(value: unknown): value is DevelopmentRole {
  return typeof value === 'string' && developmentRoles.some(role => role === value);
}

export function hasDevelopmentCredentials(email: unknown, password: unknown) {
  return typeof email === 'string' && email.trim().length > 0 && email.length <= 254
    && typeof password === 'string' && password.length > 0 && password.length <= 200;
}
