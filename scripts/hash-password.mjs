#!/usr/bin/env node
// ---------------------------------------------------------------------------
// Generate a bcrypt hash for the dashboard password, to set as the
// DASHBOARD_PASSWORD_HASH environment variable in Vercel. Storing a hash (not
// the plaintext password) is the recommended setup.
//
// Usage:
//   npm run hash-password -- "your new password"
//   npm run hash-password                      (prompts interactively)
// ---------------------------------------------------------------------------

import bcrypt from 'bcryptjs'
import readline from 'node:readline'

const ROUNDS = 12

function prompt(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer)
    })
  })
}

const fromArgs = process.argv.slice(2).join(' ').trim()
const password = fromArgs || (await prompt('New dashboard password: ')).trim()

if (!password) {
  console.error('No password provided.')
  process.exit(1)
}
if (password.length < 8) {
  console.error('Please choose a password of at least 8 characters.')
  process.exit(1)
}

const hash = await bcrypt.hash(password, ROUNDS)

console.log('\nAdd this to your environment as DASHBOARD_PASSWORD_HASH:\n')
console.log(hash)
console.log('\n(then remove any plaintext DASHBOARD_PASSWORD value).\n')
