export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { pin } = req.body;
  const correctPin = process.env.DEV_MODE_PIN;

  if (!correctPin) {
    return res.status(500).json({ error: 'Server configuration error: DEV_MODE_PIN is not set' });
  }

  if (pin === correctPin) {
    return res.status(200).json({ success: true });
  } else {
    return res.status(401).json({ success: false, error: 'Incorrect PIN' });
  }
}
