const defaultBcrypt = require('bcryptjs');

const defaultEnv = require('../config/env');
const defaultPrisma = require('./prisma');

const isValidEmail = (value) => typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const deriveUsername = (email) => {
  const localPart = String(email.split('@')[0] || '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '')
    .slice(0, 24);
  if (/^[a-z0-9._-]{3,24}$/.test(localPart)) {
    return localPart;
  }
  return 'superadmin';
};

/**
 * Creates the initial SUPERADMIN user on startup when the User table is empty.
 */
const ensureInitialSuperAdmin = async ({
  prisma = defaultPrisma,
  env = defaultEnv,
  bcrypt = defaultBcrypt
} = {}) => {
  const userCount = await prisma.user.count();
  if (userCount > 0) {
    return { created: false, reason: 'USERS_EXIST' };
  }

  const email = typeof env.initialAdminEmail === 'string' ? env.initialAdminEmail.trim().toLowerCase() : '';
  const password = typeof env.initialAdminPassword === 'string' ? env.initialAdminPassword : '';

  if (!email && !password) {
    console.warn('Bootstrap SUPERADMIN saltato: INITIAL_ADMIN_EMAIL e INITIAL_ADMIN_PASSWORD non configurati.');
    return { created: false, reason: 'MISSING_CONFIG' };
  }

  if (!isValidEmail(email)) {
    throw new Error('INITIAL_ADMIN_EMAIL non è un indirizzo email valido');
  }

  if (password.length < 12 || password.length > 128) {
    throw new Error('INITIAL_ADMIN_PASSWORD deve contenere da 12 a 128 caratteri');
  }

  const passwordHash = await bcrypt.hash(password, env.saltRounds || 12);

  try {
    const user = await prisma.user.create({
      data: {
        email,
        username: deriveUsername(email),
        fullName: 'SuperAdmin',
        passwordHash,
        role: 'SUPERADMIN'
      },
      select: {
        id: true,
        email: true,
        role: true
      }
    });

    console.log(`Utente SUPERADMIN iniziale creato: ${user.email}`);
    return { created: true, user };
  } catch (error) {
    if (error?.code === 'P2002') {
      return { created: false, reason: 'ALREADY_EXISTS' };
    }
    throw error;
  }
};

module.exports = { ensureInitialSuperAdmin };
