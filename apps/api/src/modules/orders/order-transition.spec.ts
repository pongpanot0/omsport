import { canTransitionOrder } from './order-transition';

describe('canTransitionOrder', () => {
  it('allows a draft order to enter approval', () => {
    expect(canTransitionOrder('DRAFT', 'PENDING_APPROVAL')).toBe(true);
  });

  it('rejects a completed order returning to processing', () => {
    expect(canTransitionOrder('COMPLETED', 'PROCESSING')).toBe(false);
  });
});
