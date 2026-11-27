# DebugAI V2

> AI-assisted static code analysis for Python, JavaScript, React, Node.js, and Express — without executing a submitted program.

DebugAI V2 is a final-year project that helps students understand syntax errors, common logic issues, and practical fixes in a focused workspace. It combines reliable static checks with optional AI explanations, while keeping submitted code out of a runtime environment.

## Highlights

- Supports Python, JavaScript, React, Node.js, and Express through one simple language selector.
- Checks Python with `ast.parse()` and JavaScript/JSX with a Python-native parser; Node.js and Express use JavaScript syntax checks, while React uses JSX checks.
- Detects common mistakes with deterministic static analysis, then presents Analysis, Syntax, and Suggested Fix views.
- Includes Code Health scoring, clickable issue-line markers, local analysis history, and downloadable HTML reports.
- Offers **Noob** and **Ranker** explanation modes, plus an Ask DebugAI follow-up chat for each result.
- Provides useful editor controls: Format, Reload Bug, Copy Fix, Clear, and Analyze Code.
- Uses a premium liquid-glass interface with an interactive grid and a readable solid editor.

## Privacy approach

DebugAI never executes the source code you submit. AI-powered analysis and chat require a Groq API key, while syntax checks and deterministic static checks continue to work without one.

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

Set `GROQ_API_KEY` in `backend/.env` to enable AI analysis and Ask DebugAI follow-up chat. Keep this key private: never commit it or place it in the frontend.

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

## Test

From `backend/` with the virtual environment active:

```bash
python -m unittest discover -s tests -v
```

## Team

- **Aditya Raj** — Project and AI
- **Purva Kushwaha** — UI / UX
- **Abhishek Kumar** — Backend / Logic
- **Amit Sharma** — Testing / Research
