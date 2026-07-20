import {
  findNextStep,
  findStartingStep,
  parseStepConditions,
  roleSatisfies,
  rolesSatisfying,
  stepConditionsMatch,
  validateStepSequences,
} from './workflow-matcher';

describe('roleSatisfies', () => {
  it('allows same role', () => {
    expect(roleSatisfies('MANAGER', 'MANAGER')).toBe(true);
  });

  it('allows higher roles to satisfy lower requirements', () => {
    expect(roleSatisfies('OWNER', 'STAFF')).toBe(true);
    expect(roleSatisfies('ADMIN', 'MANAGER')).toBe(true);
    expect(roleSatisfies('OWNER', 'ADMIN')).toBe(true);
  });

  it('rejects lower roles for higher requirements', () => {
    expect(roleSatisfies('STAFF', 'MANAGER')).toBe(false);
    expect(roleSatisfies('MANAGER', 'ADMIN')).toBe(false);
    expect(roleSatisfies('ADMIN', 'OWNER')).toBe(false);
  });
});

describe('rolesSatisfying', () => {
  it('returns all roles at or above the requirement', () => {
    expect(rolesSatisfying('MANAGER').sort()).toEqual(
      ['ADMIN', 'MANAGER', 'OWNER'].sort(),
    );
    expect(rolesSatisfying('OWNER')).toEqual(['OWNER']);
  });
});

describe('stepConditionsMatch', () => {
  const ctx = { total: '500.00', branchId: 'branch-1' };

  it('matches when there are no conditions', () => {
    expect(stepConditionsMatch(null, ctx)).toBe(true);
    expect(stepConditionsMatch(undefined, ctx)).toBe(true);
    expect(stepConditionsMatch({}, ctx)).toBe(true);
  });

  it('enforces minAmount inclusively', () => {
    expect(stepConditionsMatch({ minAmount: '500.00' }, ctx)).toBe(true);
    expect(stepConditionsMatch({ minAmount: '500.01' }, ctx)).toBe(false);
  });

  it('enforces maxAmount inclusively', () => {
    expect(stepConditionsMatch({ maxAmount: '500.00' }, ctx)).toBe(true);
    expect(stepConditionsMatch({ maxAmount: '499.99' }, ctx)).toBe(false);
  });

  it('enforces branchIds membership', () => {
    expect(stepConditionsMatch({ branchIds: ['branch-1'] }, ctx)).toBe(true);
    expect(stepConditionsMatch({ branchIds: ['branch-2'] }, ctx)).toBe(false);
    expect(stepConditionsMatch({ branchIds: [] }, ctx)).toBe(true);
  });

  it('combines amount and branch conditions', () => {
    expect(
      stepConditionsMatch(
        { minAmount: '100.00', maxAmount: '1000.00', branchIds: ['branch-1'] },
        ctx,
      ),
    ).toBe(true);
    expect(
      stepConditionsMatch(
        { minAmount: '100.00', branchIds: ['branch-2'] },
        ctx,
      ),
    ).toBe(false);
  });
});

describe('parseStepConditions', () => {
  it('returns null for null/undefined and invalid payloads', () => {
    expect(parseStepConditions(null)).toBeNull();
    expect(parseStepConditions(undefined)).toBeNull();
    expect(parseStepConditions({ minAmount: 'not-a-decimal' })).toBeNull();
    expect(parseStepConditions('garbage')).toBeNull();
  });

  it('parses valid conditions', () => {
    expect(
      parseStepConditions({ minAmount: '10.00', maxAmount: '20.00' }),
    ).toEqual({ minAmount: '10.00', maxAmount: '20.00' });
  });
});

describe('findStartingStep', () => {
  const ctx = { total: '5000.00', branchId: 'branch-1' };

  it('returns the first step whose conditions match', () => {
    const steps = [
      { sequence: 1, conditions: { maxAmount: '1000.00' } },
      { sequence: 2, conditions: { minAmount: '1000.01' } },
    ];
    expect(findStartingStep(steps, ctx)?.sequence).toBe(2);
  });

  it('falls back to the first step when nothing matches', () => {
    const steps = [
      { sequence: 1, conditions: { maxAmount: '10.00' } },
      { sequence: 2, conditions: { maxAmount: '20.00' } },
    ];
    expect(findStartingStep(steps, ctx)?.sequence).toBe(1);
  });

  it('returns the first step when steps have no conditions', () => {
    const steps = [
      { sequence: 2, conditions: null },
      { sequence: 1, conditions: null },
    ];
    expect(findStartingStep(steps, ctx)?.sequence).toBe(1);
  });

  it('returns null for empty step lists', () => {
    expect(findStartingStep([], ctx)).toBeNull();
  });
});

describe('findNextStep', () => {
  const ctx = { total: '5000.00', branchId: 'branch-1' };

  it('advances to the next matching step, skipping non-applicable ones', () => {
    const steps = [
      { sequence: 1, conditions: null },
      { sequence: 2, conditions: { maxAmount: '100.00' } },
      { sequence: 3, conditions: { minAmount: '1000.00' } },
    ];
    expect(findNextStep(steps, 1, ctx)?.sequence).toBe(3);
  });

  it('returns null when no later step applies', () => {
    const steps = [
      { sequence: 1, conditions: null },
      { sequence: 2, conditions: { maxAmount: '100.00' } },
    ];
    expect(findNextStep(steps, 1, ctx)).toBeNull();
    expect(findNextStep(steps, 2, ctx)).toBeNull();
  });
});

describe('validateStepSequences', () => {
  it('accepts contiguous sequences starting at 1 in any order', () => {
    expect(validateStepSequences([{ sequence: 1 }])).toBe(true);
    expect(
      validateStepSequences([{ sequence: 2 }, { sequence: 1 }, { sequence: 3 }]),
    ).toBe(true);
  });

  it('rejects gaps, duplicates, wrong start, and empty lists', () => {
    expect(validateStepSequences([])).toBe(false);
    expect(validateStepSequences([{ sequence: 2 }])).toBe(false);
    expect(validateStepSequences([{ sequence: 1 }, { sequence: 3 }])).toBe(
      false,
    );
    expect(validateStepSequences([{ sequence: 1 }, { sequence: 1 }])).toBe(
      false,
    );
  });
});
