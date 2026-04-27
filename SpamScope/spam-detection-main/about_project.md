Product Requirements Document (PRD): Social Media Comment Analyzer

1. Product Overview
   A web-based analytics tool designed to help users identify and analyze spam in the comment sections of major social media platforms. By simply pasting a link to a post or video, users receive a detailed breakdown of spam activity and the true sentiment of their genuine audience.

2. Target Audience
   Primary: Content creators, community managers, and moderators who need to assess the health of their comment sections.

Secondary: Everyday users curious about bot activity and fake engagement on viral posts.

3. User Flow
   Input: The user visits the web app and pastes a URL (YouTube, Instagram, TikTok, or X) into the main search bar.

Processing: The backend automatically detects the platform, fetches the top-level comments and first-level replies, and sends them to the AI for analysis.

Results: The user is shown an analytics dashboard displaying the visual breakdown of the comment section.

4. Core Features & Analytics Dashboard
   The app will strictly be an analytical "read-only" tool for the MVP. The dashboard will feature:

The Spam Percentage: A clear, high-level metric showing what percentage of the total comments are classified as spam.

Spam Categorization: A pie chart breaking down the types of spam detected (e.g., Crypto Scams, Phishing Links, Bot Chains, Self-Promotion).

Timeline of Attack: A time-series graph showing when the spam comments were posted to help identify coordinated bot attacks.

Spammer Leaderboard: A list of the most active spammer usernames/handles in that specific comment section.

Genuine Audience Sentiment: An analysis of the non-spam comments, categorizing the real audience's reaction as Positive, Negative, or Neutral.

5. Technical Architecture (Tech Stack)
   The application will be built using the MERN stack, combined with external APIs for data extraction and AI processing.

Frontend (React.js):

Built with React (using Vite for fast compiling).

Styling: Tailwind CSS for rapid, responsive UI development.

Data Visualization: Recharts for rendering the pie charts (spam categories) and line graphs (attack timelines).

Backend (Node.js & Express.js):

Handles all API routing and secure data fetching (keeping API keys hidden from the client).

Orchestrates the flow of data between the social platforms, the AI, and the database.

Database (MongoDB):

Used primarily for caching. When a URL is analyzed, the results are saved in MongoDB. If another user inputs the same URL, the backend serves the cached result to save time and API costs.

Mongoose will be used for database modeling.

Data Extraction Strategy: \* Depth: Fetching top-level comments and first-level replies only.

YouTube: Official YouTube Data API v3.

Instagram/TikTok/X: Third-party extraction APIs (e.g., Apify or RapidAPI) to bypass strict official API limits.

AI & Machine Learning Engine:

An LLM API (such as Gemini or OpenAI).

The LLM will perform both Spam Classification (matching against predefined categories) and Sentiment Analysis (evaluating the tone of real comments).
