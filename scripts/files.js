// Moves uploaded files from this computer to Supabase Storage, checks them, then switches the app over.
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { storage } from '../server/node.js'
const env = process.env
const stop = (message) => {
  console.error('\nNothing was switched: ' + message + '\n')
  process.exit(1)
}
if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY)
  stop('paste both S3 access keys into the .env file and save it.')
if (!env.S3_ENDPOINT) stop('S3_ENDPOINT is missing in the .env file.')
const bucket = env.S3_BUCKET || 'lms-files'
const reasons = {
  InvalidAccessKeyId: 'the Access key ID is wrong.',
  SignatureDoesNotMatch: 'the Secret access key is wrong.',
  AccessDenied: 'these keys are not allowed to use Storage. Create new S3 access keys.',
}
try {
  const store = await storage(bucket)
  await store.create()
  const names = await readdir('.local/files').catch(() => [])
  for (const name of names) {
    const bytes = await readFile('.local/files/' + name)
    await store.put(name, bytes)
    if (!bytes.equals(Buffer.from(await store.get(name)))) stop(name + ' did not copy correctly.')
  }
  const text = await readFile('.env', 'utf8')
  const line = 'S3_BUCKET=' + bucket
  await writeFile(
    '.env',
    /^#? ?S3_BUCKET=.*$/m.test(text)
      ? text.replace(/^#? ?S3_BUCKET=.*$/m, line)
      : text.trimEnd() + '\n' + line + '\n',
  )
  console.log(
    '\nDone. ' +
      names.length +
      ' files were moved to Supabase Storage (' +
      bucket +
      ') and checked.\nNew uploads will be saved there too. Start the app with: npm run dev\n',
  )
} catch (e) {
  stop(reasons[e.name] || e.message)
}
