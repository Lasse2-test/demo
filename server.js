const express = require('express');
const fetch = require('node-fetch');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const ENTUR_API = 'https://api.entur.io/journey-planner/v3/graphql';
const GEOCODER_API = 'https://api.entur.io/geocoder/v1/autocomplete';
const CLIENT_NAME = 'reiseforslag-demo';

// Autocomplete stedsnavn
app.get('/api/autocomplete', async (req, res) => {
  const { q } = req.query;
  if (!q || q.length < 2) return res.json([]);

  try {
    const url = `${GEOCODER_API}?text=${encodeURIComponent(q)}&lang=no&size=8&layers=venue,address`;
    const response = await fetch(url, {
      headers: { 'ET-Client-Name': CLIENT_NAME }
    });
    const data = await response.json();
    const results = (data.features || []).map(f => ({
      id: f.properties.id,
      name: f.properties.label,
      category: f.properties.category?.[0] || '',
    }));
    res.json(results);
  } catch (err) {
    console.error('Autocomplete error:', err.message);
    res.status(500).json({ error: 'Kunne ikke hente stedsforslag' });
  }
});

// Søk reiseruter
app.post('/api/trips', async (req, res) => {
  const { fromId, toId, dateTime, numTripPatterns = 5 } = req.body;

  if (!fromId || !toId || !dateTime) {
    return res.status(400).json({ error: 'fromId, toId og dateTime er påkrevd' });
  }

  const query = `
    {
      trip(
        from: { place: "${fromId}" }
        to: { place: "${toId}" }
        dateTime: "${dateTime}"
        numTripPatterns: ${numTripPatterns}
        transportModes: [
          { transportMode: rail },
          { transportMode: bus },
          { transportMode: metro },
          { transportMode: tram },
          { transportMode: water }
        ]
      ) {
        tripPatterns {
          duration
          expectedEndTime
          expectedStartTime
          legs {
            mode
            distance
            duration
            expectedStartTime
            expectedEndTime
            fromPlace {
              name
              quay {
                publicCode
              }
            }
            toPlace {
              name
            }
            line {
              publicCode
              name
              transportMode
              operator {
                name
              }
            }
            interchangeTo {
              staySeated
            }
          }
        }
      }
    }
  `;

  try {
    const response = await fetch(ENTUR_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ET-Client-Name': CLIENT_NAME,
      },
      body: JSON.stringify({ query }),
    });

    const data = await response.json();

    if (data.errors) {
      console.error('GraphQL errors:', data.errors);
      return res.status(400).json({ error: data.errors[0].message });
    }

    res.json(data.data?.trip || { tripPatterns: [] });
  } catch (err) {
    console.error('Trip search error:', err.message);
    res.status(500).json({ error: 'Kunne ikke hente reiseruter' });
  }
});

app.listen(PORT, () => {
  console.log(`Reiseforslag-server kjører på http://localhost:${PORT}`);
});
