import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { UserModel, type AppRole } from './models.ts';

const accountRoles = ['GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER', 'GOVERNMENT_EMPLOYEE'] as const satisfies readonly AppRole[];

async function hiddenPrompt(label: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') throw new Error('Account creation requires an interactive terminal so passwords are not echoed or passed as command arguments.');
  stdout.write(label);
  stdin.setEncoding('utf8');
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error?: Error) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
      if (error) reject(error); else resolve(value);
    };
    const onData = (chunk: string) => {
      for (const character of chunk) {
        if (character === '\u0003') return finish(new Error('Account creation cancelled.'));
        if (character === '\r' || character === '\n') return finish();
        if (character === '\u007f' || character === '\b') value = value.slice(0, -1);
        else if (character >= ' ' && character !== '\u007f') value += character;
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  if (process.env.NODE_ENV !== 'production') throw new Error('Run this account provisioning command with NODE_ENV=production.');
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI must point to the intended production database.');
  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    const name = (await prompt.question('Government employee name: ')).trim();
    const email = (await prompt.question('Government employee email: ')).trim().toLowerCase();
    const organization = (await prompt.question('Department or organization: ')).trim();
    const requestedRole = (await prompt.question(`Role (${accountRoles.join('/')}): `)).trim();
    if (name.length < 2 || name.length > 120) throw new Error('Name must be between 2 and 120 characters.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('Enter a valid work email address.');
    if (organization.length < 2 || organization.length > 180) throw new Error('Organization must be between 2 and 180 characters.');
    if (!accountRoles.includes(requestedRole as typeof accountRoles[number])) throw new Error('Choose an allowed government employee role.');
    prompt.close();

    const password = await hiddenPrompt('Initial password (hidden): ');
    const confirmation = await hiddenPrompt('Confirm initial password (hidden): ');
    if (password !== confirmation) throw new Error('The passwords did not match.');
    if (password.length < 16 || password.length > 200) throw new Error('Initial password must be between 16 and 200 characters.');

    await mongoose.connect(process.env.MONGODB_URI);
    if (await UserModel.exists({ email })) throw new Error('An account already exists for this email; no account was changed.');
    const passwordHash = await bcrypt.hash(password, 12);
    const role = requestedRole as typeof accountRoles[number];
    const user = await UserModel.create({
      name, email, organization, role, passwordHash, isActive: true, demonstration: false
    });
    console.log(`Created active ${user.role} account ${user.email}. Share the initial password using an approved secure channel.`);
  } finally {
    prompt.close();
    await mongoose.disconnect().catch(() => undefined);
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Government account provisioning failed.');
  process.exitCode = 1;
});
