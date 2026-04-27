# SpamScope — Social Media Comment Analyzer

A web-based analytics tool that analyzes social media post URLs and returns a dashboard of spam activity and genuine audience sentiment. Uses **Hugging Face pre-trained multilingual models** for spam classification, sentiment analysis, and spam-type tagging (including Russian), with real **YouTube Data API v3** and **Apify Instagram Comment Scraper** integrations for fetching comments.

## Tech Stack

| Layer    | Tech |
| -------- | ---- |
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, Recharts |
| Backend  | Node.js, Express.js, TypeScript |
| Database | MongoDB + Mongoose |
| AI/ML    | Hugging Face Inference API (multilingual pre-trained models) |
| Data     | YouTube Data API v3, Apify Instagram Comment Scraper |

## Prerequisites

- Node.js 18+
- MongoDB: local instance or [MongoDB Atlas](https://www.mongodb.com/atlas) (free tier works)
- Hugging Face API token ([create one](https://huggingface.co/settings/tokens))
- YouTube Data API v3 key ([enable in Google Cloud Console](https://console.cloud.google.com/apis/library/youtube.googleapis.com))
- Apify API token for Instagram support ([free account at console.apify.com](https://console.apify.com/sign-up))

### Connecting to MongoDB Atlas

1. Create a free cluster at [cloud.mongodb.com](https://cloud.mongodb.com).
2. Create a database user (Database Access → Add New User).
3. In Network Access, add your IP (or `0.0.0.0/0` for development only).
4. Get the connection string: Clusters → Connect → Connect your application → copy the URI.
5. In `back/.env` set:
   ```bash
   MONGODB_URI=mongodb+srv://YOUR_USER:YOUR_PASSWORD@YOUR_CLUSTER.mongodb.net/spamscope?retryWrites=true&w=majority
   ```

## Setup

### Backend

```bash
cd back
cp .env.example .env   # fill in API keys (see below)
npm install
npm run dev
```

### Frontend

```bash
cd front
cp .env.example .env   # optional; defaults to /api proxy
npm install
npm run dev
```

Frontend runs on `http://localhost:5173` by default.

## Environment Variables

### Backend (`.env` in `back/`)

```bash
MONGODB_URI=mongodb://localhost:27017/spamscope
PORT=5001

# Google OAuth (optional, for user accounts)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:5001/api/auth/google/callback
SESSION_SECRET=change-me-in-production
FRONTEND_URL=http://localhost:5173

# AI & Data APIs (required)
HF_API_KEY=your-huggingface-api-token
YOUTUBE_API_KEY=your-youtube-data-api-key

# Instagram comment scraping (optional — falls back to mock data if not set)
APIFY_API_TOKEN=your-apify-api-token
```

## How It Works

1. **URL Input**: User pastes a social media post URL.
2. **Platform Detection**: Backend identifies the platform (YouTube, Instagram, TikTok, X).
3. **Comment Fetching**: For YouTube, real comments are fetched via the YouTube Data API v3 (up to 500 comments). For Instagram, comments are fetched via the Apify Instagram Comment Scraper (up to 500 comments including replies). Other platforms use simulated data.
4. **AI Classification**: Comments are sent to multilingual Hugging Face models for spam detection, sentiment analysis, and spam category tagging. Each comment is classified as spam (with category) or genuine (with sentiment).
5. **Dashboard**: Results are displayed with spam percentage, category breakdown, attack timeline, spammer leaderboard, and audience sentiment.
6. **Caching**: Results are cached in MongoDB. Repeat analyses of the same URL return cached data.

### Spam Categories

- **Crypto Scams**: Cryptocurrency, NFT, trading, investment scams
- **Phishing Links**: Suspicious URLs, shortened links to malicious sites
- **Bot Chains**: Bot-generated repetitive comments, coordinated spam
- **Self-Promotion**: Unsolicited channel/account promotion

### Fallback Behavior

If the model API is unavailable, the system falls back to a heuristic classifier (keyword/pattern matching, including Russian keywords) so the app remains functional.

## API

- **POST /api/analyze**
  Body: `{ "url": "https://..." }`
  Returns: `AnalysisResult` with spam analysis, timeline, leaderboard, sentiment, and per-comment classifications.

## Project Structure

```
/
├── front/                 # Vite + React
│   ├── src/
│   │   ├── components/    # UrlForm, Dashboard, charts, ui primitives
│   │   ├── lib/           # api.ts, platformDetector
│   │   ├── types/
│   │   ├── App.tsx
│   │   └── main.tsx
│   └── ...
├── back/                  # Express
│   ├── src/
│   │   ├── models/        # Analysis, User (Mongoose)
│   │   ├── routes/        # analyze, auth, me
│   │   ├── services/
│   │   │   ├── huggingFaceClient.ts # Hugging Face SDK wrapper, multilingual classification
│   │   │   ├── aiAnalyzer.ts        # Orchestrates classification → aggregated stats
│   │   │   ├── commentFetcher.ts    # YouTube API + Apify Instagram + mock fallback
│   │   │   └── platformDetector.ts  # URL → platform detection
│   │   └── index.ts
│   └── ...
└── README.md
```
