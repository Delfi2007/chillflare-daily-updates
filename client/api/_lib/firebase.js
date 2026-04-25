import { readFileSync } from 'fs'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'daily-updates-c376b'
const VALID_STATUSES = ['In Progress', 'Completed', 'Pending', 'Delayed']

let firestore = null

const resolveFirebaseCredential = () => {
  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH
  if (serviceAccountPath) {
    const parsed = JSON.parse(readFileSync(serviceAccountPath, 'utf8'))
    return cert(parsed)
  }

  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  if (serviceAccountJson) {
    return cert(JSON.parse(serviceAccountJson))
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_PRIVATE_KEY

  if (clientEmail && privateKey) {
    return cert({
      projectId: FIREBASE_PROJECT_ID,
      clientEmail,
      privateKey: privateKey.replace(/\\n/g, '\n').replace(/\n/g, '\n'),
    })
  }

  return null
}

export const getDb = () => {
  if (firestore) {
    return firestore
  }

  const credential = resolveFirebaseCredential()

  if (!getApps().length) {
    if (!credential) {
      throw new Error(
        'Firebase credentials missing. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY.',
      )
    }

    initializeApp({
      credential,
      projectId: FIREBASE_PROJECT_ID,
    })
  }

  firestore = getFirestore()
  return firestore
}

export const isValidDate = (dateValue) => /^\d{4}-\d{2}-\d{2}$/.test(dateValue)

export const toResponseLog = (id, log) => ({
  id,
  logDate: log.logDate,
  title: log.title,
  description: log.description,
  status: log.status,
  createdAt: log.createdAt,
  updatedAt: log.updatedAt,
})

export { VALID_STATUSES }
