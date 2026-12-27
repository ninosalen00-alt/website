import { createApp } from '../server/index.js'

// Vercel keeps the incoming URL on a same-origin function rewrite.
// The pool is reused on warm requests. All authorization is checked in Express.
export default createApp({ serverless: true })
