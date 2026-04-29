import * as http from 'http';
import * as crypto from 'crypto';
import { AddressInfo } from 'net';
import chalk from 'chalk';
import ora from 'ora';
import open from 'open';
import { saveCredentials } from './credentials';

const BACKEND_URL = process.env.INSIGHTA_API_URL || 'http://localhost:8080';
const GITHUB_CLIENT_ID = process.env.INSIGHTA_CLIENT_ID || 'Ov23likOJVjPds8DaCHU';

function generatePKCE() {
  const codeVerifier = crypto.randomBytes(48).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}

export async function loginCommand() {
  const spinner = ora('Starting login...').start();

  const state = crypto.randomBytes(16).toString('hex');
  const { codeVerifier, codeChallenge } = generatePKCE();

  // Start local callback server on random port
  const server = http.createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const redirectUri = `http://127.0.0.1:${port}/callback`;

  // Build GitHub OAuth URL with PKCE
  const authUrl = new URL('https://github.com/login/oauth/authorize');
  authUrl.searchParams.set('client_id', GITHUB_CLIENT_ID);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', 'read:user user:email');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  spinner.stop();
  console.log(chalk.cyan('\nOpening GitHub in your browser...'));
  console.log(chalk.gray('If browser does not open, visit:\n') + chalk.underline(authUrl.toString()));

  await open(authUrl.toString());
  spinner.start('Waiting for GitHub callback...');

  // Wait for callback
  const { code, callbackState } = await new Promise<{ code: string; callbackState: string }>(
    (resolve, reject) => {
      const timeout = setTimeout(() => {
        server.close();
        reject(new Error('Login timed out after 5 minutes'));
      }, 5 * 60 * 1000);

      server.on('request', (req, res) => {
        const url = new URL(req.url!, `http://127.0.0.1:${port}`);
        const code = url.searchParams.get('code');
        const callbackState = url.searchParams.get('state');
        const error = url.searchParams.get('error');

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <html>
            <body style="font-family:sans-serif;text-align:center;padding:60px;background:#0d1117;color:#e6edf3">
              <h2 style="color:#3fb950">✓ Login successful</h2>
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

  // Validate state
  if (callbackState !== state) {
    spinner.fail('State mismatch — possible CSRF attack');
    process.exit(1);
  }

  spinner.text = 'Exchanging code with backend...';

  const res = await fetch(`${BACKEND_URL}/auth/github/cli`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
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