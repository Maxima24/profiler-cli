import * as http from 'http';
import * as crypto from 'crypto';
import { AddressInfo } from 'net';
import chalk from 'chalk';
import ora from 'ora';
import open from 'open';
import { saveCredentials } from '../credentials';

const BACKEND_URL = process.env.INSIGHTA_API_URL || 'http://localhost:8080';
const GITHUB_CLIENT_ID = process.env.INSIGHTA_CLIENT_ID || 'Ov23liVlak1gl9vAOfYp';
const CLI_PORT = 9876;
// In your CLI loginCommand, add this debug log:
const REDIRECT_URI = `http://127.0.0.1:${CLI_PORT}/callback`;
console.log(chalk.yellow('Using redirect URI:'), REDIRECT_URI);
console.log(chalk.gray('Expected by GitHub: http://127.0.0.1:9876/callback'));

function generatePKCE() {
  const codeVerifier = crypto.randomBytes(48).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}

export async function loginCommand() {
  const state = crypto.randomBytes(16).toString('hex');
  const { codeVerifier, codeChallenge } = generatePKCE();

  const server = http.createServer();
  await new Promise<void>((resolve) => server.listen(CLI_PORT, '127.0.0.1', resolve));

  const authUrl = new URL('https://github.com/login/oauth/authorize');
  authUrl.searchParams.set('client_id', GITHUB_CLIENT_ID);
  authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
  authUrl.searchParams.set('scope', 'read:user user:email');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  console.log(chalk.cyan('\nOpening GitHub in your browser...'));
  console.log(chalk.gray('Auth URL: ') + authUrl.toString());

  await open(authUrl.toString());

  const spinner = ora('Waiting for GitHub callback...').start();

  const { code, callbackState } = await new Promise<{ code: string; callbackState: string }>(
    (resolve, reject) => {
      const timeout = setTimeout(() => {
        server.close();
        reject(new Error('Login timed out after 5 minutes'));
      }, 5 * 60 * 1000);

      server.on('request', (req, res) => {
        const url = new URL(req.url!, `http://127.0.0.1:${CLI_PORT}`);
        const code = url.searchParams.get('code');
        const callbackState = url.searchParams.get('state');
        const error = url.searchParams.get('error');

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <html>
            <body style="font-family:sans-serif;text-align:center;padding:60px;background:#0d1117;color:#e6edf3">
              <h2 style="color:#3fb950">&#10003; Login successful</h2>
              <p>You can close this tab and return to your terminal.</p>
            </body>
          </html>
        `);

        clearTimeout(timeout);
        server.close();

        if (error) reject(new Error(`GitHub OAuth error: ${error}`));
        else resolve({ code: code!, callbackState: callbackState! });
      });
    },
  );

  if (callbackState !== state) {
    spinner.fail('State mismatch — possible CSRF attack');
    process.exit(1);
  }

  spinner.text = 'Exchanging code with backend...';
// Add this right before the fetch call to your backend
console.log(chalk.red('\n🔍=== CLI DEBUG ==='));
console.log(chalk.yellow('REDIRECT_URI value:'), JSON.stringify(REDIRECT_URI));
console.log(chalk.yellow('REDIRECT_URI length:'), REDIRECT_URI.length);
console.log(chalk.yellow('Expected by GitHub:'), 'http://127.0.0.1:9876/callback');
console.log(chalk.yellow('Do they match?'), REDIRECT_URI === 'http://127.0.0.1:9876/callback');
console.log(chalk.red('===================\n'));

// Now send to backend
const res = await fetch(`${BACKEND_URL}/auth/github/cli`, {  // ← Changed from /exchange to /cli
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    code,
    code_verifier: codeVerifier,
    redirect_uri: REDIRECT_URI,
    state,
  }),
});   

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    spinner.fail(`Auth failed: ${err.message || res.statusText}`);
    process.exit(1);
  }

  const data = await res.json();

  saveCredentials({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    username: data.user.username,
    role: data.user.role,
    email: data.user.email,
    avatar_url: data.user.avatar_url,
  });

  spinner.succeed(
    chalk.green('Logged in as ') +
    chalk.bold.white(`@${data.user.username}`) +
    chalk.gray(` (${data.user.role})`),
  );
}