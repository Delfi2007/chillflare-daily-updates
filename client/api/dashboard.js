import { getDb, toResponseLog } from './_lib/firebase.js'

export default async function handler(_req, res) {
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
}
