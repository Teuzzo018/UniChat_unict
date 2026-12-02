const bcrypt = require('bcryptjs');

const env = require('../src/config/env');

const isValidEmail = (value) => typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

async function main() {
  const password = process.env.CREATOR_PASSWORD;
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new Error('CREATOR_PASSWORD deve contenere da 12 a 128 caratteri');
  }

  const passwordHash = await bcrypt.hash(password, env.saltRounds);
  const prisma = require('../src/lib/prisma');

  try {
    await prisma.$transaction(async (tx) => {
      const existingSuperadmin = await tx.user.findFirst({
        where: { role: 'SUPERADMIN' },
        select: { id: true }
      });

      let creatorId;
      if (existingSuperadmin) {
        const updated = await tx.user.update({
          where: { id: existingSuperadmin.id },
          data: {
            passwordHash,
            suspendedAt: null
          },
          select: { id: true }
        });
        creatorId = updated.id;
      } else {
        const email = env.initialAdminEmail;
        if (!isValidEmail(email)) {
          throw new Error('Nessun SUPERADMIN esistente: imposta INITIAL_ADMIN_EMAIL nel .env');
        }
        const localPart = String(email.split('@')[0] || '')
          .toLowerCase()
          .replace(/[^a-z0-9._-]+/g, '')
          .slice(0, 24);
        const username = /^[a-z0-9._-]{3,24}$/.test(localPart) ? localPart : 'superadmin';

        const creator = await tx.user.upsert({
          where: { email },
          create: {
            email,
            username,
            fullName: 'SuperAdmin',
            passwordHash,
            role: 'SUPERADMIN'
          },
          update: {
            passwordHash,
            role: 'SUPERADMIN',
            suspendedAt: null
          },
          select: { id: true }
        });
        creatorId = creator.id;
      }

      await tx.session.deleteMany({ where: { userId: creatorId } });
    });

    console.log('Password del SuperAdmin aggiornata. Le sessioni precedenti sono state revocate.');
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .catch((error) => {
    console.error('Impossibile aggiornare il SuperAdmin:', error.message);
    process.exitCode = 1;
  });
