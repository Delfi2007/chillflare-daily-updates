import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import fs from 'fs'
import path from 'path'
import { readFileSync } from 'fs'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = process.env.PORT || 4000
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'daily-updates-c376b'
const VALID_STATUSES = ['In Progress', 'Completed', 'Pending', 'Delayed']

app.use(cors())
app.use(express.json())

let firestore = null

const resolveFirebaseCredential = () => {
  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH
  if (serviceAccountPath) {
    const parsed = JSON.parse(readFileSync(serviceAccountPath, 'utf8'))
    return cert(parsed)
  }

  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  if (serviceAccountJson) {
    const parsed = JSON.parse(serviceAccountJson)
    return cert(parsed)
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

const getDb = () => {
  if (firestore) {
    return firestore
  }

  const credential = resolveFirebaseCredential()

  if (!getApps().length) {
    if (credential) {
      initializeApp({
        credential,
        projectId: FIREBASE_PROJECT_ID,
      })
    } else {
      throw new Error(
        'Firebase credentials missing. Set FIREBASE_SERVICE_ACCOUNT_PATH, FIREBASE_SERVICE_ACCOUNT_JSON, or FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY.',
      )
    }
  }

  firestore = getFirestore()
  return firestore
}

const isValidDate = (dateValue) => /^\d{4}-\d{2}-\d{2}$/.test(dateValue)

const toResponseLog = (id, log) => ({
  id,
  logDate: log.logDate,
  title: log.title,
  description: log.description,
  status: log.status,
  createdAt: log.createdAt,
  updatedAt: log.updatedAt,
})

app.get('/api/logs', async (req, res) => {
  try {
    const dateValue = req.query.date

    if (!dateValue || !isValidDate(dateValue)) {
      res.status(400).json({ error: 'A valid date query (YYYY-MM-DD) is required.' })
      return
    }

    const db = getDb()
    const snapshot = await db.collection('logs').where('logDate', '==', dateValue).get()

    const logs = snapshot.docs
      .map((doc) => toResponseLog(doc.id, doc.data()))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))

    res.json(logs)
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch logs.', details: error.message })
  }
})

app.get('/api/calendar-dates', async (_req, res) => {
  try {
    const db = getDb()
    const snapshot = await db.collection('logs').get()

    const counts = new Map()
    snapshot.forEach((doc) => {
      const logDate = doc.data().logDate
      if (!logDate) {
        return
      }
      counts.set(logDate, (counts.get(logDate) || 0) + 1)
    })

    const rows = [...counts.entries()]
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date))

    res.json(rows)
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch calendar markers.', details: error.message })
  }
})

app.get('/api/dashboard', async (_req, res) => {
  try {
    const db = getDb()
    const snapshot = await db.collection('logs').get()

    const allLogs = snapshot.docs.map((doc) => toResponseLog(doc.id, doc.data()))

    const totals = {
      totalLogs: allLogs.length,
      completed: allLogs.filter((log) => log.status === 'Completed').length,
      inProgress: allLogs.filter((log) => log.status === 'In Progress').length,
      pending: allLogs.filter((log) => log.status === 'Pending').length,
      delayed: allLogs.filter((log) => log.status === 'Delayed').length,
    }

    const recent = [...allLogs]
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      .slice(0, 8)

    res.json({
      ...totals,
      recent,
    })
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch dashboard data.', details: error.message })
  }
})

app.post('/api/logs', async (req, res) => {
  try {
    const { logDate, title, description, status } = req.body

    if (!isValidDate(logDate) || !title || !description || !VALID_STATUSES.includes(status)) {
      res.status(400).json({
        error: 'Invalid payload. Required fields: logDate, title, description, status.',
      })
      return
    }

    const db = getDb()
    const now = new Date().toISOString()

    const payload = {
      logDate,
      title: title.trim(),
      description: description.trim(),
      status,
      createdAt: now,
      updatedAt: now,
    }

    const docRef = await db.collection('logs').add(payload)

    res.status(201).json({
      id: docRef.id,
      ...payload,
    })
  } catch (error) {
    res.status(500).json({ error: 'Failed to create log.', details: error.message })
  }
})

app.put('/api/logs/:id', async (req, res) => {
  try {
    const { id } = req.params
    const { title, description, status } = req.body

    if (!title || !description || !VALID_STATUSES.includes(status)) {
      res.status(400).json({
        error: 'Invalid payload. Required fields: title, description, status.',
      })
      return
    }

    const db = getDb()
    const docRef = db.collection('logs').doc(id)
    const existing = await docRef.get()

    if (!existing.exists) {
      res.status(404).json({ error: 'Log not found.' })
      return
    }

    await docRef.update({
      title: title.trim(),
      description: description.trim(),
      status,
      updatedAt: new Date().toISOString(),
    })

    const updated = await docRef.get()
    res.json(toResponseLog(updated.id, updated.data()))
  } catch (error) {
    res.status(500).json({ error: 'Failed to update log.', details: error.message })
  }
})

app.delete('/api/logs/:id', async (req, res) => {
  try {
    const { id } = req.params

    const db = getDb()
    const docRef = db.collection('logs').doc(id)
    const existing = await docRef.get()

    if (!existing.exists) {
      res.status(404).json({ error: 'Log not found.' })
      return
    }

    await docRef.delete()
    res.status(204).send()
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete log.', details: error.message })
  }
})

const maybeServeClient = () => {
  const clientDist = path.resolve(__dirname, '../client/dist')
  const indexFile = path.join(clientDist, 'index.html')

  if (!fs.existsSync(indexFile)) {
    return
  }

  app.use(express.static(clientDist))

  app.get(/^\/(?!api).*/, (_req, res) => {
    res.sendFile(indexFile)
  })
}

if (process.env.VERCEL !== '1') {
  maybeServeClient()
  app.listen(PORT, () => {
    try {
      getDb()
      console.log(`WORK TRACKER API is running on port ${PORT}`)
      console.log(`Firebase project: ${FIREBASE_PROJECT_ID}`)
    } catch (error) {
      console.error('Firebase connection failed:', error.message)
    }
  })
}

export default app
