# DebugAI V2

DebugAI V2 analyzes Python, JavaScript, React, Node.js, and Express snippets without executing submitted code.

## What changed

- Premium SaaS-style two-panel interface based on the Stitch design.
- Five-language selector: Python, JavaScript, React, Node.js, and Express.
- Faint interactive grid: its focused yellow glow brightens after the pointer rests on it.
- Separate Analysis, Syntax, and Suggested Fix result tabs.
- Functional Format, Reload Bug, Copy Fix, Clear, and Analyze controls.
- Python syntax checking with `ast.parse()` plus JavaScript/JSX syntax checking through a Python-native parser that also works on Vercel.
- Node.js and Express use JavaScript syntax checking; React uses JSX syntax checking.
- Deterministic static checks for common Python, JavaScript, React, Node.js, and Express mistakes.
- Code Health score, clickable issue-line markers, recent local analysis history, and downloadable HTML reports.
- Noob or Ranker explanation modes, plus an Ask DebugAI follow-up chat for each analysis.
- Liquid-glass visual treatment with a readable solid code editor.

## Run locally

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
test -f .env || cp .env.example .env
python app.py
```

Set `GROQ_API_KEY` in `backend/.env` to enable AI analysis and Ask DebugAI follow-up chat. Syntax checking and deterministic static checks work without it.

### Ask DebugAI safeguards

- Questions are limited to 600 characters and eight questions per minute per active backend instance.
- The chat is instructed to discuss only the submitted snippet and its analysis; it never executes code.
- Recent messages are supplied only to preserve context; simple acknowledgements such as “ok” are answered locally and do not call the AI.
- Likely API keys and private keys are rejected before a chat request is sent.
- Conversations live only in the current browser view. Do not paste passwords, tokens, personal data, or private source code.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open the address displayed by Vite, usually `http://127.0.0.1:5173`.

## Deploy on Vercel

Yes — this can be deployed on Vercel's free Hobby plan as a personal, non-commercial final-year project, within its usage limits. Create **two Vercel projects** from the same GitHub repository so the website and private API key remain properly separated.

### 1. Deploy the backend API

1. Import the repository into Vercel and set **Root Directory** to `backend`.
2. Vercel detects the Flask app in `app.py`; `backend/vercel.json` allows up to 60 seconds for an AI response.
3. Add these Vercel environment variables:

   ```text
   GROQ_API_KEY=your_private_groq_key
   GROQ_MODEL=openai/gpt-oss-20b
   FRONTEND_ORIGIN=https://your-frontend-project.vercel.app
   ```

4. Deploy and copy the backend URL, for example `https://debugai-api.vercel.app`.

### 2. Deploy the frontend

1. Import the same repository again and set **Root Directory** to `frontend`.
2. Add this Vercel environment variable before deploying:

   ```text
   VITE_API_BASE_URL=https://debugai-api.vercel.app
   ```

3. Deploy. After Vercel gives you the frontend URL, update `FRONTEND_ORIGIN` in the backend project to that exact URL and redeploy the backend.

Never put `GROQ_API_KEY` in the frontend project or commit it to GitHub. The frontend only receives the backend URL; the key stays on the backend.

## Test

From `backend/` with the virtual environment active:

```bash
python -m unittest discover -s tests -v
```
