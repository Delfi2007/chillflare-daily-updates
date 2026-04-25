import { getDb } from './_lib/firebase.js'

export default async function handler(_req, res) {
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
}
