/**
 * Deterministic idempotent seed for ABC Distribution demo org.
 * Usage: pnpm --filter @repo/api exec ts-node --transpile-only prisma/seed.ts
 */
import { PrismaClient, Prisma } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASSWORD = 'Demo1234!';
const ORG_SLUG = 'abc-distribution';

const BRANCHES = [
  { code: 'BKK', name: 'Bangkok', city: 'Bangkok' },
  { code: 'CNX', name: 'Chiang Mai', city: 'Chiang Mai' },
  { code: 'HKT', name: 'Phuket', city: 'Phuket' },
  { code: 'KKC', name: 'Khon Kaen', city: 'Khon Kaen' },
  { code: 'HDY', name: 'Hat Yai', city: 'Songkhla' },
];

const CATEGORIES = [
  'Premium Beef',
  'Seafood',
  'Poultry',
  'Dry Goods',
  'Beverages',
];

function money(n: number) {
  return new Prisma.Decimal(n.toFixed(2));
}

async function main() {
  const passwordHash = await argon2.hash(DEMO_PASSWORD, {
    type: argon2.argon2id,
  });

  let org = await prisma.organization.findUnique({ where: { slug: ORG_SLUG } });
  if (!org) {
    org = await prisma.organization.create({
      data: {
        name: 'ABC Distribution',
        slug: ORG_SLUG,
        plan: 'PRO',
        timezone: 'Asia/Bangkok',
        currency: 'THB',
      },
    });
  }

  await prisma.$executeRawUnsafe(
    `SELECT set_config('app.current_org_id', $1, false)`,
    org.id,
  );

  let owner = await prisma.user.findFirst({
    where: { organizationId: org.id, email: DEMO_EMAIL },
  });
  if (!owner) {
    owner = await prisma.user.create({
      data: {
        organizationId: org.id,
        email: DEMO_EMAIL,
        passwordHash,
        firstName: 'Demo',
        lastName: 'Owner',
        role: 'OWNER',
        status: 'ACTIVE',
      },
    });
  }

  const STAFF_EMAIL = 'staff@example.com';
  let staff = await prisma.user.findFirst({
    where: { organizationId: org.id, email: STAFF_EMAIL },
  });
  if (!staff) {
    staff = await prisma.user.create({
      data: {
        organizationId: org.id,
        email: STAFF_EMAIL,
        passwordHash,
        firstName: 'Demo',
        lastName: 'Staff',
        role: 'STAFF',
        status: 'ACTIVE',
      },
    });
  }

  const ADMIN_EMAIL = 'admin@example.com';
  let admin = await prisma.user.findFirst({
    where: { organizationId: org.id, email: ADMIN_EMAIL },
  });
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        organizationId: org.id,
        email: ADMIN_EMAIL,
        passwordHash,
        firstName: 'Demo',
        lastName: 'Admin',
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    });
  }

  const MANAGER_EMAIL = 'manager@example.com';
  let manager = await prisma.user.findFirst({
    where: { organizationId: org.id, email: MANAGER_EMAIL },
  });
  if (!manager) {
    manager = await prisma.user.create({
      data: {
        organizationId: org.id,
        email: MANAGER_EMAIL,
        passwordHash,
        firstName: 'Demo',
        lastName: 'Manager',
        role: 'MANAGER',
        status: 'ACTIVE',
      },
    });
  }

  const branches = [];
  for (const b of BRANCHES) {
    const existing = await prisma.branch.findFirst({
      where: { organizationId: org.id, code: b.code },
    });
    branches.push(
      existing ??
        (await prisma.branch.create({
          data: {
            organizationId: org.id,
            code: b.code,
            name: b.name,
            city: b.city,
            address: `${b.name} Distribution Hub`,
            phone: '+66-2-000-0000',
          },
        })),
    );
  }

  // Give non-owner personas access to every demo branch for reliable RBAC demos.
  for (const user of [staff, admin, manager]) {
    for (const branch of branches) {
      const existingLink = await prisma.userBranch.findFirst({
        where: {
          organizationId: org.id,
          userId: user.id,
          branchId: branch.id,
        },
      });
      if (!existingLink) {
        await prisma.userBranch.create({
          data: {
            organizationId: org.id,
            userId: user.id,
            branchId: branch.id,
          },
        });
      }
    }
  }

  // Default multi-stage-capable approval workflow (single MANAGER step)
  let workflow = await prisma.approvalWorkflow.findFirst({
    where: {
      organizationId: org.id,
      entityType: 'ORDER',
      name: 'Default Order Approval',
    },
    include: { steps: true },
  });
  if (!workflow) {
    workflow = await prisma.approvalWorkflow.create({
      data: {
        organizationId: org.id,
        name: 'Default Order Approval',
        entityType: 'ORDER',
        priority: 0,
        isActive: true,
        version: 1,
        steps: {
          create: {
            organizationId: org.id,
            sequence: 1,
            name: 'Manager approval',
            requiredRole: 'MANAGER',
            minimumApprovals: 1,
          },
        },
      },
      include: { steps: true },
    });
  }

  const categories = [];
  for (const name of CATEGORIES) {
    const existing = await prisma.category.findFirst({
      where: { organizationId: org.id, name },
    });
    categories.push(
      existing ??
        (await prisma.category.create({
          data: {
            organizationId: org.id,
            name,
            description: `${name} assortment`,
          },
        })),
    );
  }

  const customerCount = await prisma.customer.count({
    where: { organizationId: org.id },
  });
  if (customerCount < 500) {
    const toCreate = 500 - customerCount;
    for (let i = 0; i < toCreate; i++) {
      const n = customerCount + i + 1;
      await prisma.customer.create({
        data: {
          organizationId: org.id,
          branchId: branches[n % branches.length]!.id,
          customerCode: `CUS-${String(n).padStart(5, '0')}`,
          name: n % 5 === 0 ? `ABC Restaurant ${n}` : `Customer ${n}`,
          companyName: n % 5 === 0 ? `ABC Restaurant ${n} Co., Ltd.` : null,
          email: `customer${n}@example.com`,
          phone: `+66-8${String(10000000 + n).slice(0, 8)}`,
          address: `${n} Sukhumvit Rd`,
          taxId: n % 3 === 0 ? `TAX${n}` : null,
          customerType: n % 5 === 0 ? 'COMPANY' : 'INDIVIDUAL',
          status: n % 40 === 0 ? 'INACTIVE' : 'ACTIVE',
        },
      });
    }
  }

  const productCount = await prisma.product.count({
    where: { organizationId: org.id },
  });
  const products = await prisma.product.findMany({
    where: { organizationId: org.id },
  });

  if (productCount < 100) {
    for (let i = productCount; i < 100; i++) {
      const n = i + 1;
      const isWagyu = n === 1;
      const product = await prisma.product.create({
        data: {
          organizationId: org.id,
          categoryId: categories[n % categories.length]!.id,
          sku: isWagyu ? 'WAGYU-A5-RIBEYE' : `SKU-${String(n).padStart(4, '0')}`,
          name: isWagyu ? 'Wagyu A5 Ribeye' : `Product ${n}`,
          description: isWagyu
            ? 'Premium Japanese Wagyu A5 ribeye steak'
            : `Catalog item ${n}`,
          unit: 'kg',
          costPrice: money(isWagyu ? 1800 : 50 + (n % 40) * 12),
          sellPrice: money(isWagyu ? 3200 : 80 + (n % 40) * 18),
          status: 'ACTIVE',
          imageUrl: null,
        },
      });
      products.push(product);

      for (const [idx, branch] of branches.entries()) {
        await prisma.inventory.create({
          data: {
            organizationId: org.id,
            productId: product.id,
            branchId: branch.id,
            quantityOnHand: isWagyu ? (idx === 0 ? 50 : idx === 1 ? 30 : 20) : 20 + ((n + idx) % 80),
            reservedQuantity: 0,
            reorderLevel: 10,
          },
        });
      }
    }
  }

  const allCustomers = await prisma.customer.findMany({
    where: { organizationId: org.id, deletedAt: null },
    take: 500,
  });
  const allProducts = await prisma.product.findMany({
    where: { organizationId: org.id, deletedAt: null, status: 'ACTIVE' },
  });

  const orderCount = await prisma.order.count({
    where: { organizationId: org.id },
  });

  if (orderCount < 1000 && allCustomers.length && allProducts.length) {
    const statuses = [
      'DRAFT',
      'PENDING_APPROVAL',
      'APPROVED',
      'PROCESSING',
      'COMPLETED',
      'REJECTED',
      'CANCELLED',
    ] as const;

    for (let i = orderCount; i < 1000; i++) {
      const n = i + 1;
      const customer = allCustomers[n % allCustomers.length]!;
      const branch = branches[n % branches.length]!;
      const product = allProducts[n % allProducts.length]!;
      const qty = 1 + (n % 5);
      const unitPrice = product.sellPrice;
      const subtotal = unitPrice.mul(qty);
      const discountAmount = money(n % 7 === 0 ? 50 : 0);
      const taxRate = money(7);
      const taxable = Prisma.Decimal.max(subtotal.minus(discountAmount), 0);
      const taxAmount = taxable.mul(taxRate).div(100).toDecimalPlaces(2);
      const total = taxable.plus(taxAmount).toDecimalPlaces(2);
      const status = statuses[n % statuses.length]!;

      const order = await prisma.order.create({
        data: {
          organizationId: org.id,
          branchId: branch.id,
          customerId: customer.id,
          orderNumber: `ORD-${10001 + n}`,
          status,
          subtotal,
          discountAmount,
          taxRate,
          taxAmount,
          total,
          currency: 'THB',
          createdById: owner.id,
          approvedById: ['APPROVED', 'PROCESSING', 'COMPLETED'].includes(status)
            ? owner.id
            : null,
          approvedAt: ['APPROVED', 'PROCESSING', 'COMPLETED'].includes(status)
            ? new Date()
            : null,
          items: {
            create: [
              {
                organizationId: org.id,
                productId: product.id,
                skuSnapshot: product.sku,
                nameSnapshot: product.name,
                quantity: qty,
                unitPrice,
                lineSubtotal: subtotal,
              },
            ],
          },
          statusHistory: {
            create: [
              {
                organizationId: org.id,
                fromStatus: null,
                toStatus: 'DRAFT',
                changedById: owner.id,
                comment: 'Seeded order',
              },
              ...(status !== 'DRAFT'
                ? [
                    {
                      organizationId: org.id,
                      fromStatus: 'DRAFT' as const,
                      toStatus: status,
                      changedById: owner.id,
                      comment: 'Seeded status',
                    },
                  ]
                : []),
            ],
          },
        },
      });

      if (n % 20 === 0) {
        await prisma.activityLog.create({
          data: {
            organizationId: org.id,
            actorId: owner.id,
            action: 'order.created',
            entityType: 'customer',
            entityId: customer.id,
            summary: `Created order ${order.orderNumber}`,
          },
        });
      }

      // Pending approval requests for PENDING_APPROVAL seeded orders
      if (status === 'PENDING_APPROVAL' && workflow.steps[0]) {
        const existingReq = await prisma.approvalRequest.findFirst({
          where: {
            organizationId: org.id,
            entityType: 'ORDER',
            entityId: order.id,
            status: 'PENDING',
          },
        });
        if (!existingReq) {
          await prisma.approvalRequest.create({
            data: {
              organizationId: org.id,
              workflowId: workflow.id,
              workflowVersion: workflow.version,
              entityType: 'ORDER',
              entityId: order.id,
              status: 'PENDING',
              currentStepId: workflow.steps[0].id,
              currentSequence: 1,
              requestedById: owner.id,
            },
          });
        }
      }

      if (n % 50 === 0) {
        await prisma.auditLog.create({
          data: {
            organizationId: org.id,
            userId: owner.id,
            action: 'order.created',
            entityType: 'order',
            entityId: order.id,
            afterData: { orderNumber: order.orderNumber, status },
          },
        });
        await prisma.notification.create({
          data: {
            organizationId: org.id,
            userId: owner.id,
            type: 'order.seeded',
            title: `Order ${order.orderNumber}`,
            body: `Seeded order ${order.orderNumber} is ${status}`,
            entityType: 'order',
            entityId: order.id,
            dedupeKey: `seed:order:${order.id}`,
          },
        });
      }
    }
  }

  // Backfill approval requests for existing PENDING_APPROVAL orders (idempotent).
  // Use staff as requester so OWNER/MANAGER can act without self-approval blocks.
  if (workflow.steps[0]) {
    const pendingOrders = await prisma.order.findMany({
      where: { organizationId: org.id, status: 'PENDING_APPROVAL' },
      select: { id: true, orderNumber: true },
      take: 50,
    });
    for (const order of pendingOrders) {
      const existingReq = await prisma.approvalRequest.findFirst({
        where: {
          organizationId: org.id,
          entityType: 'ORDER',
          entityId: order.id,
          status: 'PENDING',
        },
      });
      if (!existingReq) {
        await prisma.approvalRequest.create({
          data: {
            organizationId: org.id,
            workflowId: workflow.id,
            workflowVersion: workflow.version,
            entityType: 'ORDER',
            entityId: order.id,
            status: 'PENDING',
            currentStepId: workflow.steps[0].id,
            currentSequence: 1,
            requestedById: staff.id,
          },
        });
      } else if (existingReq.requestedById === owner.id) {
        await prisma.approvalRequest.update({
          where: { id: existingReq.id },
          data: { requestedById: staff.id },
        });
      }
    }
  }

  // Sample audit + notification if none exist yet.
  const auditCount = await prisma.auditLog.count({
    where: { organizationId: org.id },
  });
  if (auditCount === 0) {
    const sampleOrder = await prisma.order.findFirst({
      where: { organizationId: org.id },
      orderBy: { createdAt: 'desc' },
    });
    if (sampleOrder) {
      await prisma.auditLog.create({
        data: {
          organizationId: org.id,
          userId: owner.id,
          action: 'order.seeded',
          entityType: 'order',
          entityId: sampleOrder.id,
          afterData: {
            orderNumber: sampleOrder.orderNumber,
            status: sampleOrder.status,
          },
          ipAddress: '127.0.0.1',
        },
      });
    }
  } else {
    // Ensure at least one visible compliance sample for demo owner.
    const ownerAudit = await prisma.auditLog.count({
      where: { organizationId: org.id, userId: owner.id },
    });
    if (ownerAudit === 0) {
      const sampleOrder = await prisma.order.findFirst({
        where: { organizationId: org.id },
      });
      if (sampleOrder) {
        await prisma.auditLog.create({
          data: {
            organizationId: org.id,
            userId: owner.id,
            action: 'order.seeded',
            entityType: 'order',
            entityId: sampleOrder.id,
            afterData: {
              orderNumber: sampleOrder.orderNumber,
              status: sampleOrder.status,
            },
            ipAddress: '127.0.0.1',
          },
        });
      }
    }
  }

  const notificationCount = await prisma.notification.count({
    where: { organizationId: org.id },
  });
  if (notificationCount === 0) {
    await prisma.notification.create({
      data: {
        organizationId: org.id,
        userId: owner.id,
        type: 'system.welcome',
        title: 'Welcome to enterprise ops',
        body: 'Approvals, notifications, audit log, and assistant are ready.',
        dedupeKey: `seed:welcome:${owner.id}`,
      },
    });
  }

  console.log(
    JSON.stringify(
      {
        organization: org.slug,
        demoUser: DEMO_EMAIL,
        password: DEMO_PASSWORD,
        branches: await prisma.branch.count({ where: { organizationId: org.id } }),
        customers: await prisma.customer.count({ where: { organizationId: org.id } }),
        products: await prisma.product.count({ where: { organizationId: org.id } }),
        orders: await prisma.order.count({ where: { organizationId: org.id } }),
        workflows: await prisma.approvalWorkflow.count({
          where: { organizationId: org.id },
        }),
        approvalRequests: await prisma.approvalRequest.count({
          where: { organizationId: org.id },
        }),
        notifications: await prisma.notification.count({
          where: { organizationId: org.id },
        }),
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
