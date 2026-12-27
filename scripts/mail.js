// Sends one test email: npm run test:mail -- you@gmail.com
import { mailer } from '../server/node.js'
const to = process.argv[2]
const stop = (message) => {
  console.error('\n' + message + '\n')
  process.exit(1)
}
if (!to?.includes('@')) stop('Add your email address: npm run test:mail -- you@gmail.com')
const send = await mailer(process.env)
if (!send) stop('SMTP_USER and SMTP_PASSWORD are not in the .env file yet.')
try {
  await send(to, 'Edu Connect test email', 'Email works. Password reset links can be sent now.')
  console.log('\nSent to ' + to + '. Check the inbox and the spam folder.\n')
} catch (e) {
  stop(
    e.code === 'EAUTH'
      ? 'The email account refused the login. Use the 16-letter Google app password, not your normal password.'
      : 'The email could not be sent: ' + e.message,
  )
}
