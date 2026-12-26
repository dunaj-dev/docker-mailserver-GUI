const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const dotenv = require('dotenv');
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');
const dockerMailserver = require('./dockerMailserver');
const { normalizeDomain } = require('./domainUtils');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || '127.0.0.1';
const ADMIN_USER = process.env.ADMIN_USER;
const ADMIN_PASS = process.env.ADMIN_PASS;
const adminUserDigest = ADMIN_USER
  ? crypto.createHash('sha256').update(ADMIN_USER).digest()
  : null;
const adminPassDigest = ADMIN_PASS
  ? crypto.createHash('sha256').update(ADMIN_PASS).digest()
  : null;

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Docker Mailserver GUI API',
      version: '1.0.0',
      description: 'API for Docker Mailserver GUI',
    },
  },
  apis: ['./*.js'], // files containing annotations as above
};

const specs = swaggerJsdoc(options);

const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

function isSafeString(value, maxLength) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= maxLength &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

function isEmailAddress(value) {
  return isSafeString(value, 254) && /^[^\s@]+@[^\s@]+$/.test(value);
}

function matchesCredential(value, expectedDigest, expectedValue) {
  const digest = crypto.createHash('sha256').update(value).digest();
  return (
    crypto.timingSafeEqual(digest, expectedDigest) &&
    value.length === expectedValue.length
  );
}

function requireAuthentication(req, res, next) {
  if (!ADMIN_USER || !ADMIN_PASS) {
    return res.status(503).json({ error: 'Authentication is not configured' });
  }

  const authorization = req.get('authorization') || '';
  const basicCredentials = authorization.match(
    /^Basic ([A-Za-z0-9+/]+={0,2})$/i,
  );
  if (basicCredentials) {
    const encodedCredentials = basicCredentials[1];
    const decodedCredentials = Buffer.from(encodedCredentials, 'base64').toString(
      'utf8',
    );
    const separator = decodedCredentials.indexOf(':');

    if (
      separator > 0 &&
      Buffer.from(decodedCredentials, 'utf8').toString('base64') ===
      encodedCredentials
    ) {
      const username = decodedCredentials.slice(0, separator);
      const password = decodedCredentials.slice(separator + 1);
      const usernameMatches = matchesCredential(
        username,
        adminUserDigest,
        ADMIN_USER,
      );
      const passwordMatches = matchesCredential(
        password,
        adminPassDigest,
        ADMIN_PASS,
      );

      if (usernameMatches && passwordMatches) {
        return next();
      }
    }
  }

  res.set(
    'WWW-Authenticate',
    'Basic realm="Docker Mailserver GUI", charset="UTF-8"',
  );
  return res.status(401).json({ error: 'Authentication required' });
}

// Middleware
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, !origin || allowedOrigins.has(origin));
    },
  }),
);
app.use(requireAuthentication);
app.use(express.json({ limit: '16kb' }));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs));

// Routes
app.get('/api/auth', (req, res) => {
  res.json({ authenticated: true });
});

/**
 * @swagger
 * /api/status:
 *   get:
 *     summary: Get server status
 *     description: Retrieve the status of the docker-mailserver
 *     responses:
 *       200:
 *         description: Server status
 *       500:
 *         description: Unable to connect to docker-mailserver
 */
app.get('/api/status', async (req, res) => {
  try {
    const status = await dockerMailserver.getServerStatus();
    res.json(status);
  } catch (error) {
    res.status(500).json({ error: 'Unable to connect to docker-mailserver' });
  }
});

// Endpoint for retrieving email accounts
/**
 * @swagger
 * /api/accounts:
 *   get:
 *     summary: Get email accounts
 *     description: Retrieve all email accounts
 *     responses:
 *       200:
 *         description: List of email accounts
 *       500:
 *         description: Unable to retrieve accounts
 */
app.get('/api/accounts', async (req, res) => {
  try {
    const accounts = await dockerMailserver.getAccounts();
    res.json(accounts);
  } catch (error) {
    res.status(500).json({ error: 'Unable to retrieve accounts' });
  }
});

// Endpoint for adding a new email account
/**
 * @swagger
 * /api/accounts:
 *   post:
 *     summary: Add a new email account
 *     description: Add a new email account to the docker-mailserver
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *                 description: Email address of the new account
 *               password:
 *                 type: string
 *                 description: Password for the new account
 *     responses:
 *       201:
 *         description: Account created successfully
 *       400:
 *         description: Email and password are required
 *       500:
 *         description: Unable to create account
 */
app.post('/api/accounts', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!isEmailAddress(email) || !isSafeString(password, 1024)) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const result = await dockerMailserver.addAccount(email, password);
    res.status(201).json({ message: 'Account created successfully', email });
  } catch (error) {
    res.status(500).json({ error: 'Unable to create account' });
  }
});

// Endpoint for deleting an email account
/**
 * @swagger
 * /api/accounts/{email}:
 *   delete:
 *     summary: Delete an email account
 *     description: Delete an email account from the docker-mailserver
 *     parameters:
 *       - in: path
 *         name: email
 *         required: true
 *         schema:
 *           type: string
 *         description: Email address of the account to delete
 *     responses:
 *       200:
 *         description: Account deleted successfully
 *       400:
 *         description: Email is required
 *       500:
 *         description: Unable to delete account
 */
app.delete('/api/accounts/:email', async (req, res) => {
  try {
    const { email } = req.params;
    if (!isEmailAddress(email)) {
      return res.status(400).json({ error: 'Valid email is required' });
    }
    await dockerMailserver.deleteAccount(email);
    res.json({ message: 'Account deleted successfully', email });
  } catch (error) {
    res.status(500).json({ error: 'Unable to delete account' });
  }
});

// Endpoint for updating an email account password
/**
 * @swagger
 * /api/accounts/{email}/password:
 *   put:
 *     summary: Update an email account password
 *     description: Update the password for an existing email account
 *     parameters:
 *       - in: path
 *         name: email
 *         required: true
 *         schema:
 *           type: string
 *         description: Email address of the account to update
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               password:
 *                 type: string
 *                 description: New password for the account
 *     responses:
 *       200:
 *         description: Password updated successfully
 *       400:
 *         description: Email and password are required
 *       500:
 *         description: Unable to update password
 */
app.put('/api/accounts/:email/password', async (req, res) => {
  try {
    const { email } = req.params;
    const { password } = req.body || {};

    if (!isEmailAddress(email)) {
      return res.status(400).json({ error: 'Valid email is required' });
    }
    if (!isSafeString(password, 1024)) {
      return res.status(400).json({ error: 'Password is required' });
    }

    await dockerMailserver.updateAccountPassword(email, password);
    res.json({ message: 'Password updated successfully', email });
  } catch (error) {
    res.status(500).json({ error: 'Unable to update password' });
  }
});

// Endpoint for retrieving aliases
/**
 * @swagger
 * /api/aliases:
 *   get:
 *     summary: Get aliases
 *     description: Retrieve all email aliases
 *     responses:
 *       200:
 *         description: List of email aliases
 *       500:
 *         description: Unable to retrieve aliases
 */
app.get('/api/aliases', async (req, res) => {
  try {
    const aliases = await dockerMailserver.getAliases();
    res.json(aliases);
  } catch (error) {
    res.status(500).json({ error: 'Unable to retrieve aliases' });
  }
});

// Endpoint for adding an alias
/**
 * @swagger
 * /api/aliases:
 *   post:
 *     summary: Add a new alias
 *     description: Add a new email alias to the docker-mailserver
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               source:
 *                 type: string
 *                 description: Source email address for the alias
 *               destination:
 *                 type: string
 *                 description: Destination email address for the alias
 *     responses:
 *       201:
 *         description: Alias created successfully
 *       400:
 *         description: Source and destination are required
 *       500:
 *         description: Unable to create alias
 */
app.post('/api/aliases', async (req, res) => {
  try {
    const { source, destination } = req.body || {};
    if (!isSafeString(source, 254) || !isSafeString(destination, 254)) {
      return res
        .status(400)
        .json({ error: 'Source and destination are required' });
    }
    await dockerMailserver.addAlias(source, destination);
    res
      .status(201)
      .json({ message: 'Alias created successfully', source, destination });
  } catch (error) {
    res.status(500).json({ error: 'Unable to create alias' });
  }
});

// Endpoint for deleting an alias
/**
 * @swagger
 * /api/aliases/{source}/{destination}:
 *   delete:
 *     summary: Delete an alias
 *     description: Delete an email alias from the docker-mailserver
 *     parameters:
 *       - in: path
 *         name: source
 *         required: true
 *         schema:
 *           type: string
 *         description: Source email address of the alias to delete
 *       - in: path
 *         name: destination
 *         required: true
 *         schema:
 *           type: string
 *         description: Destination email address of the alias to delete
 *     responses:
 *       200:
 *         description: Alias deleted successfully
 *       400:
 *         description: Source and destination are required
 *       500:
 *         description: Unable to delete alias
 */
app.delete('/api/aliases/:source/:destination', async (req, res) => {
  try {
    const { source, destination } = req.params;
    if (!isSafeString(source, 254)) {
      return res.status(400).json({ error: 'Source is required' });
    }

    if (!isSafeString(destination, 254)) {
      return res.status(400).json({ error: 'Destination is required' });
    }
    await dockerMailserver.deleteAlias(source, destination);
    res.json({ message: 'Alias deleted successfully', source, destination });
  } catch (error) {
    res.status(500).json({ error: 'Unable to delete alias' });
  }
});

/**
 * @swagger
 * /api/domains:
 *   get:
 *     summary: Get configured mail domains
 *     description: List domains found in accounts, alias sources, and DKIM configuration files
 *     responses:
 *       200:
 *         description: List of configured domains
 *       500:
 *         description: Unable to retrieve domains
 */
app.get('/api/domains', async (req, res) => {
  try {
    const domains = await dockerMailserver.getDomains();
    res.json(domains);
  } catch (error) {
    res.status(500).json({ error: 'Unable to retrieve domains' });
  }
});

/**
 * @swagger
 * /api/domains:
 *   post:
 *     summary: Onboard a domain by creating its DKIM key
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - domain
 *             properties:
 *               domain:
 *                 type: string
 *                 description: Domain to create a DKIM key for
 *     responses:
 *       201:
 *         description: DKIM key created and public DNS record returned
 *       200:
 *         description: Existing public DKIM record returned without rotating the key
 *       400:
 *         description: Invalid domain name
 *       500:
 *         description: Unable to create DKIM key
 */
app.post('/api/domains', async (req, res) => {
  const domain = normalizeDomain(req.body?.domain);
  if (!domain) {
    return res.status(400).json({ error: 'Invalid domain name' });
  }

  try {
    const result = await dockerMailserver.onboardDomain(domain);
    res.status(result.created ? 201 : 200).json(result);
  } catch (error) {
    res.status(500).json({ error: 'Unable to create DKIM key' });
  }
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error.type === 'entity.too.large' || error.status === 413) {
    return res.status(413).json({ error: 'Request body too large' });
  }
  if (error.type === 'entity.parse.failed' || error.status === 400) {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  return res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`Server running on port ${PORT}`);

    if (process.env.DEBUG_DOCKER === 'true') {
      console.log('🐞 Docker debug mode is ENABLED');
    }
  });
}

module.exports = app;
