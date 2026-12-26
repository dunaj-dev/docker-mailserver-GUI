const Docker = require('dockerode');
const { PassThrough } = require('stream');
const {
  DKIM_SELECTOR,
  getDkimPrivateKeyPaths,
  getDkimRecordPaths,
  getDomainFromDkimPath,
  getDomainsFromAddresses,
  normalizeDomain,
} = require('./domainUtils');
const docker = new Docker({ socketPath: '/var/run/docker.sock' });
const MAX_EXEC_OUTPUT_BYTES = 1024 * 1024;

// Docker container name for docker-mailserver
const DOCKER_CONTAINER = process.env.DOCKER_CONTAINER || 'mailserver';

// Debug flag
const DEBUG = process.env.DEBUG_DOCKER === 'true';

/**
 * Debug logger that only logs if DEBUG is true
 * @param {string} message - Message to log
 */
function debugLog(message) {
  if (DEBUG) {
    console.log(`[DOCKER-DEBUG] ${message}`);
  }
}

/**
 * Escapes a string for safe use in shell commands by wrapping it in single quotes
 * and escaping any single quotes within the string
 * @param {string} arg - Argument to escape
 * @return {string} Escaped argument safe for shell execution
 */
function escapeShellArg(arg) {
  // Replace single quotes with '\'' (end quote, escaped quote, start quote)
  // Then wrap the entire string in single quotes
  return `'${arg.replace(/'/g, '\'\\\'\'')}'`;
}

/**
 * Executes a command in the docker-mailserver container
 * @param {string} command Command to execute
 * @return {Promise<string>} stdout from the command
 */
async function execInContainer(command) {
  try {
    debugLog(`Executing command in container ${DOCKER_CONTAINER}`);

    // Get container instance
    const container = docker.getContainer(DOCKER_CONTAINER);

    // Create exec instance
    const exec = await container.exec({
      Cmd: ['sh', '-c', command],
      AttachStdout: true,
      AttachStderr: true,
    });

    // Start exec instance
    const stream = await exec.start();

    // Collect output
    return new Promise((resolve, reject) => {
      let stdoutData = '';
      let stderrData = '';
      let outputBytes = 0;
      const stdout = new PassThrough();
      const stderr = new PassThrough();

      stdout.on('data', (chunk) => {
        outputBytes += chunk.length;
        if (outputBytes > MAX_EXEC_OUTPUT_BYTES) {
          stream.destroy();
          reject(new Error('Container command output exceeded size limit'));
          return;
        }
        stdoutData += chunk.toString();
      });

      stderr.on('data', (chunk) => {
        outputBytes += chunk.length;
        if (outputBytes > MAX_EXEC_OUTPUT_BYTES) {
          stream.destroy();
          reject(new Error('Container command output exceeded size limit'));
          return;
        }
        stderrData += chunk.toString();
      });

      stream.on('error', (err) => {
        debugLog('Command error');
        reject(err);
      });

      stream.on('end', async () => {
        try {
          const execResult = await exec.inspect();
          if (execResult.ExitCode !== 0) {
            reject(
              new Error(
                stderrData.trim() ||
                `Container command failed with exit code ${execResult.ExitCode}`,
              ),
            );
            return;
          }

          resolve(stdoutData);
        } catch (error) {
          reject(error);
        }
      });

      docker.modem.demuxStream(stream, stdout, stderr);
    });
  } catch (error) {
    console.error('Error executing command in container');
    debugLog('Execution error');
    throw error;
  }
}

/**
 * Executes a setup.sh command in the docker-mailserver container
 * @param {string} setupCommand Command to pass to setup.sh
 * @return {Promise<string>} stdout from the command
 */
async function execSetup(setupCommand) {
  // The setup.sh script is usually located at /usr/local/bin/setup.sh or /usr/local/bin/setup in docker-mailserver
  debugLog('Executing setup command');
  return execInContainer(`/usr/local/bin/setup ${setupCommand}`);
}

// Function to retrieve email accounts
async function getAccounts() {
  try {
    debugLog('Getting email accounts list');
    const stdout = await execSetup('email list');

    // Parse multiline output with regex to extract email and size information
    const accounts = [];
    const accountLineRegex =
      /\* ([\w\-\.@]+) \( ([\w\.\~]+) \/ ([\w\.\~]+) \) \[(\d+)%\](.*)$/;

    // Process each line individually
    const lines = stdout.split('\n').filter((line) => line.trim().length > 0);

    for (let i = 0; i < lines.length; i++) {
      // Clean the line from binary control characters
      const line = lines[i].replace(/[\x00-\x1F\x7F-\x9F]/g, '').trim();

      // Check if line contains * which indicates an account entry
      if (line.includes('*')) {
        const match = line.match(accountLineRegex);

        if (match) {
          const email = match[1];
          const usedSpace = match[2];
          const totalSpace = match[3] === '~' ? 'unlimited' : match[3];
          const usagePercent = match[4];

          debugLog('Parsed account details');

          accounts.push({
            email,
            storage: {
              used: usedSpace,
              total: totalSpace,
              percent: usagePercent + '%',
            },
          });
        } else {
          debugLog('Failed to parse account line');
        }
      }
    }

    debugLog(`Found ${accounts.length} accounts`);
    return accounts;
  } catch (error) {
    console.error('Error retrieving accounts');
    debugLog('Account retrieval error');
    throw new Error('Unable to retrieve account list');
  }
}

// Function to add a new email account
async function addAccount(email, password) {
  try {
    debugLog('Adding new email account');
    await execSetup(
      `email add ${escapeShellArg(email)} ${escapeShellArg(password)}`,
    );
    debugLog('Account created');
    return { success: true, email };
  } catch (error) {
    console.error('Error adding account');
    debugLog('Account creation error');
    throw new Error('Unable to add email account');
  }
}

// Function to update an email account password
async function updateAccountPassword(email, password) {
  try {
    debugLog('Updating account password');
    await execSetup(
      `email update ${escapeShellArg(email)} ${escapeShellArg(password)}`,
    );
    debugLog('Account password updated');
    return { success: true, email };
  } catch (error) {
    console.error('Error updating account password');
    debugLog('Account password update error');
    throw new Error('Unable to update email account password');
  }
}

// Function to delete an email account
async function deleteAccount(email) {
  try {
    debugLog('Deleting email account');
    await execSetup(`email del ${escapeShellArg(email)}`);
    debugLog('Account deleted');
    return { success: true, email };
  } catch (error) {
    console.error('Error deleting account');
    debugLog('Account deletion error');
    throw new Error('Unable to delete email account');
  }
}

// Function to retrieve aliases
async function getAliases() {
  try {
    debugLog('Getting aliases list');
    const stdout = await execSetup('alias list');
    const aliases = [];

    // Parse each line in the format "* source destination"
    const lines = stdout.split('\n').filter((line) => line.trim().length > 0);

    // Modified regex to be more tolerant of control characters that might appear in the output
    const aliasRegex = /\* ([\w\-\.@]+) ([\w\-\.@]+)$/;

    for (let i = 0; i < lines.length; i++) {
      // Clean the line from binary control characters
      const line = lines[i].replace(/[\x00-\x1F\x7F-\x9F]/g, '').trim();

      if (line.includes('*')) {
        const match = line.match(aliasRegex);
        if (match) {
          const source = match[1];
          const destination = match[2];
          debugLog('Parsed alias');

          aliases.push({
            source,
            destination,
          });
        } else {
          debugLog('Failed to parse alias line');
        }
      }
    }

    debugLog(`Found ${aliases.length} aliases`);
    return aliases;
  } catch (error) {
    console.error('Error retrieving aliases');
    debugLog('Alias retrieval error');
    throw new Error('Unable to retrieve alias list');
  }
}

// Function to add an alias
async function addAlias(source, destination) {
  try {
    debugLog('Adding new alias');
    await execSetup(
      `alias add ${escapeShellArg(source)} ${escapeShellArg(destination)}`,
    );
    debugLog('Alias created');
    return { success: true, source, destination };
  } catch (error) {
    console.error('Error adding alias');
    debugLog('Alias creation error');
    throw new Error('Unable to add alias');
  }
}

// Function to delete an alias
async function deleteAlias(source, destination) {
  try {
    debugLog('Deleting alias');
    await execSetup(
      `alias del ${escapeShellArg(source)} ${escapeShellArg(destination)}`,
    );
    debugLog('Alias deleted');
    return { success: true, source, destination };
  } catch (error) {
    console.error('Error deleting alias');
    debugLog('Alias deletion error');
    throw new Error('Unable to delete alias');
  }
}

async function getDomains() {
  try {
    const [accounts, aliases, dkimPaths] = await Promise.all([
      getAccounts(),
      getAliases(),
      execInContainer(
        `for dir in /tmp/docker-mailserver/opendkim/keys /tmp/docker-mailserver/rspamd/dkim; do [ -d "$dir" ] || continue; find "$dir" -maxdepth 2 -type f -name 'mail.txt' -print; find "$dir" -maxdepth 2 -type f -name '*-mail.public.dns.txt' -print; find "$dir" -maxdepth 2 -type f -name '*mail-*.public.dns.txt' -print; done 2>/dev/null`,
      ),
    ]);

    const addresses = [
      ...accounts.map((account) => account.email),
      ...aliases.map((alias) => alias.source),
    ];
    const domains = [
      ...getDomainsFromAddresses(addresses),
      ...dkimPaths
        .split('\n')
        .map((filePath) => getDomainFromDkimPath(filePath.trim()))
        .filter(Boolean),
    ];

    return [...new Set(domains)].sort();
  } catch (error) {
    console.error('Error retrieving domains');
    throw new Error('Unable to retrieve domain list');
  }
}

async function readDkimRecord(domain) {
  const recordPaths = getDkimRecordPaths(domain);
  const escapedPaths = recordPaths.map(escapeShellArg).join(' ');
  const notFoundMarker = '__DKIM_RECORD_NOT_FOUND__';
  const stdout = await execInContainer(
    `for file in ${escapedPaths}; do if [ -f "$file" ]; then cat "$file"; exit 0; fi; done; printf '%s' '${notFoundMarker}'`,
  );
  const record = stdout.trim();

  if (!record || record === notFoundMarker) {
    return null;
  }

  return {
    domain,
    selector: DKIM_SELECTOR,
    dnsName: `${DKIM_SELECTOR}._domainkey.${domain}`,
    record,
  };
}

async function hasDkimPrivateKey(domain) {
  const keyPaths = getDkimPrivateKeyPaths(domain);
  const escapedPaths = keyPaths.map(escapeShellArg).join(' ');
  const existsMarker = '__DKIM_PRIVATE_KEY_EXISTS__';
  const stdout = await execInContainer(
    `for file in ${escapedPaths}; do if [ -f "$file" ]; then printf '%s' '${existsMarker}'; exit 0; fi; done; printf '%s' '__DKIM_PRIVATE_KEY_NOT_FOUND__'`,
  );

  return stdout.trim() === existsMarker;
}

async function onboardDomain(domain) {
  const normalizedDomain = normalizeDomain(domain);
  if (!normalizedDomain) {
    throw new Error('Invalid domain name');
  }

  try {
    let record = await readDkimRecord(normalizedDomain);
    let created = false;

    if (!record) {
      if (await hasDkimPrivateKey(normalizedDomain)) {
        throw new Error(
          'An existing DKIM private key was found, but its DNS record layout is not recognized. Refusing to replace the key.',
        );
      }

      await execSetup(
        `config dkim domain ${escapeShellArg(normalizedDomain)}`,
      );
      record = await readDkimRecord(normalizedDomain);
      if (!record) {
        throw new Error(
          'DKIM setup completed, but the public DNS record could not be found',
        );
      }
      created = true;
    }

    return { ...record, created };
  } catch (error) {
    console.error('Error onboarding domain');
    throw new Error(error.message || 'Unable to create DKIM key');
  }
}

// Function to check server status
async function getServerStatus() {
  try {
    debugLog('Getting server status');

    // Get container info
    const container = docker.getContainer(DOCKER_CONTAINER);
    const containerInfo = await container.inspect();

    // Check if container is running
    const isRunning = containerInfo.State.Running === true;
    debugLog(`Container running: ${isRunning}`);

    let diskUsage = '0%';
    let cpuUsage = '0%';
    let memoryUsage = '0MB';

    if (isRunning) {
      // Get container stats
      debugLog('Getting container stats');
      const stats = await container.stats({ stream: false });

      // Calculate CPU usage percentage
      const cpuDelta =
        stats.cpu_stats.cpu_usage.total_usage -
        stats.precpu_stats.cpu_usage.total_usage;
      const systemCpuDelta =
        stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
      const cpuPercent =
        (cpuDelta / systemCpuDelta) * stats.cpu_stats.online_cpus * 100;
      cpuUsage = `${cpuPercent.toFixed(2)}%`;

      // Calculate memory usage
      const memoryUsageBytes = stats.memory_stats.usage;
      memoryUsage = formatMemorySize(memoryUsageBytes);

      debugLog(`Resources - CPU: ${cpuUsage}, Memory: ${memoryUsage}`);

      // For disk usage, we would need to run a command inside the container
      // This could be a more complex operation involving checking specific directories
      // For simplicity, we'll set this to "N/A" or implement a basic check
      diskUsage = 'N/A';
    }

    const result = {
      status: isRunning ? 'running' : 'stopped',
      resources: {
        cpu: cpuUsage,
        memory: memoryUsage,
        disk: diskUsage,
      },
    };

    debugLog('Server status result');
    return result;
  } catch (error) {
    console.error('Error checking server status');
    debugLog('Server status error');
    return {
      status: 'unknown',
    };
  }
}

// Helper function to format memory size
function formatMemorySize(bytes) {
  if (bytes === 0) return '0B';

  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));

  return parseFloat((bytes / Math.pow(1024, i)).toFixed(2)) + sizes[i];
}

module.exports = {
  getAccounts,
  addAccount,
  updateAccountPassword,
  deleteAccount,
  getAliases,
  addAlias,
  deleteAlias,
  getDomains,
  onboardDomain,
  getServerStatus,
};
